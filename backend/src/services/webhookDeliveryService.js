const dns = require('node:dns').promises;
const http = require('node:http');
const https = require('node:https');
const { isIP } = require('node:net');
const { randomUUID } = require('node:crypto');
const { performance } = require('node:perf_hooks');
const WebhookEndpoint = require('../models/WebhookEndpoint');
const WebhookEvent = require('../models/WebhookEvent');
const WebhookDelivery = require('../models/WebhookDelivery');
const AppError = require('../utils/AppError');

const CONNECTION_TIMEOUT_MS = 5000;
const RESPONSE_TIMEOUT_MS = 10000;
const DNS_TIMEOUT_MS = 5000;
const MAX_RESPONSE_BODY_BYTES = 2048;
const DEFAULT_RETRY_CONFIG = Object.freeze({
  maxAttempts: 5,
  baseDelayMs: 1000,
  maxDelayMs: 300000,
  pollIntervalMs: 1000,
  leaseDurationMs: 60000
});

class DeliveryError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'DeliveryError';
    this.code = code;
  }
}

function getRetryConfig(env = process.env) {
  const config = {
    maxAttempts: readPositiveInteger(
      env.WEBHOOK_MAX_ATTEMPTS,
      'WEBHOOK_MAX_ATTEMPTS',
      DEFAULT_RETRY_CONFIG.maxAttempts,
      1,
      10
    ),
    baseDelayMs: readPositiveInteger(
      env.WEBHOOK_RETRY_BASE_DELAY_MS,
      'WEBHOOK_RETRY_BASE_DELAY_MS',
      DEFAULT_RETRY_CONFIG.baseDelayMs,
      1,
      3600000
    ),
    maxDelayMs: readPositiveInteger(
      env.WEBHOOK_RETRY_MAX_DELAY_MS,
      'WEBHOOK_RETRY_MAX_DELAY_MS',
      DEFAULT_RETRY_CONFIG.maxDelayMs,
      1,
      3600000
    ),
    pollIntervalMs: readPositiveInteger(
      env.WEBHOOK_WORKER_POLL_INTERVAL_MS,
      'WEBHOOK_WORKER_POLL_INTERVAL_MS',
      DEFAULT_RETRY_CONFIG.pollIntervalMs,
      100,
      60000
    ),
    leaseDurationMs: readPositiveInteger(
      env.WEBHOOK_DELIVERY_LEASE_MS,
      'WEBHOOK_DELIVERY_LEASE_MS',
      DEFAULT_RETRY_CONFIG.leaseDurationMs,
      DNS_TIMEOUT_MS + CONNECTION_TIMEOUT_MS + RESPONSE_TIMEOUT_MS + 5000,
      3600000
    )
  };

  if (config.maxDelayMs < config.baseDelayMs) {
    throw configurationError('WEBHOOK_RETRY_MAX_DELAY_MS must be at least the base delay');
  }
  return config;
}

function readPositiveInteger(value, name, fallback, minimum, maximum) {
  if (value === undefined || value === '') {
    return fallback;
  }
  if (!/^[1-9]\d*$/.test(value)) {
    throw configurationError(`${name} must be a positive integer`);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < minimum || parsed > maximum) {
    throw configurationError(`${name} must be between ${minimum} and ${maximum}`);
  }
  return parsed;
}

function configurationError(message) {
  const error = new Error(message);
  error.code = 'WEBHOOK_RETRY_CONFIGURATION';
  return error;
}

function calculateRetryDelayMs(attemptNumber, options = {}) {
  if (!Number.isSafeInteger(attemptNumber) || attemptNumber < 1) {
    throw new TypeError('Attempt number must be a positive integer');
  }
  const baseDelayMs = options.baseDelayMs || DEFAULT_RETRY_CONFIG.baseDelayMs;
  const maxDelayMs = options.maxDelayMs || DEFAULT_RETRY_CONFIG.maxDelayMs;
  const random = options.random || Math.random;
  const exponentialDelay = Math.min(maxDelayMs, baseDelayMs * (2 ** (attemptNumber - 1)));
  const halfDelay = exponentialDelay / 2;
  return Math.floor(halfDelay + random() * halfDelay);
}

async function triggerWebhookDelivery(eventId, userId, options = {}) {
  const retryConfig = { ...getRetryConfig(), ...options.retryConfig };
  const event = await WebhookEvent.findOne({ _id: eventId, userId });
  if (!event) {
    throw new AppError(404, 'EVENT_NOT_FOUND', 'Webhook event not found');
  }

  const endpoint = await WebhookEndpoint.findOne({
    _id: event.endpointId,
    userId,
    enabled: true
  });
  if (!endpoint) {
    throw new AppError(404, 'ENDPOINT_NOT_FOUND', 'Enabled webhook endpoint not found');
  }

  const deliveryId = randomUUID();
  const delivery = await WebhookDelivery.create({
    deliveryId,
    userId,
    endpointId: endpoint._id,
    eventId: event._id,
    maxAttempts: retryConfig.maxAttempts,
    status: 'pending',
    nextAttemptAt: new Date()
  });

  const linkedEvent = await WebhookEvent.updateOne(
    { _id: event._id, userId },
    { $set: { status: 'pending', latestDeliveryId: delivery._id } }
  );
  if (linkedEvent.matchedCount !== 1) {
    await WebhookDelivery.deleteOne({ _id: delivery._id });
    throw new AppError(404, 'EVENT_NOT_FOUND', 'Webhook event not found');
  }

  return processDeliveryById(delivery._id, { ...options, retryConfig });
}

async function processDeliveryById(deliveryId, options = {}) {
  const retryConfig = { ...getRetryConfig(), ...options.retryConfig };
  const claim = await claimDelivery({ _id: deliveryId }, retryConfig);
  if (!claim) {
    return WebhookDelivery.findById(deliveryId);
  }
  if (claim.exhausted) {
    return finalizeExhaustedDelivery(claim.delivery, claim.leaseToken);
  }
  return executeClaimedDelivery(claim.delivery, claim.leaseToken, options, retryConfig);
}

async function processPendingDeliveries(options = {}) {
  const retryConfig = { ...getRetryConfig(), ...options.retryConfig };
  const batchSize = options.batchSize || 10;
  let processed = 0;

  while (processed < batchSize) {
    const claim = await claimDelivery({}, retryConfig);
    if (!claim) {
      break;
    }
    if (claim.exhausted) {
      await finalizeExhaustedDelivery(claim.delivery, claim.leaseToken);
    } else {
      await executeClaimedDelivery(claim.delivery, claim.leaseToken, options, retryConfig);
    }
    processed += 1;
  }

  return processed;
}

async function claimDelivery(filter, retryConfig) {
  const now = new Date();
  const leaseToken = randomUUID();
  const leaseUntil = new Date(now.getTime() + retryConfig.leaseDurationMs);
  const exhaustedFilter = {
    ...filter,
    status: 'processing',
    $expr: {
      $gte: [
        { $ifNull: ['$attemptCount', 0] },
        { $ifNull: ['$maxAttempts', retryConfig.maxAttempts] }
      ]
    },
    leaseUntil: { $lte: now }
  };
  const exhaustedDelivery = await WebhookDelivery.findOneAndUpdate(
    exhaustedFilter,
    { $set: { leaseToken, leaseUntil } },
    { returnDocument: 'after' }
  ).select('+leaseToken +leaseUntil');
  if (exhaustedDelivery) {
    return { delivery: exhaustedDelivery, leaseToken, exhausted: true };
  }

  const eligibleFilter = {
    ...filter,
    $expr: {
      $lt: [
        { $ifNull: ['$attemptCount', 0] },
        { $ifNull: ['$maxAttempts', retryConfig.maxAttempts] }
      ]
    },
    $or: [
      { status: 'pending', nextAttemptAt: { $lte: now } },
      { status: 'retry_scheduled', nextAttemptAt: { $lte: now } },
      { status: 'processing', leaseUntil: { $lte: now } }
    ]
  };
  const delivery = await WebhookDelivery.findOneAndUpdate(
    eligibleFilter,
    {
      $set: { status: 'processing', nextAttemptAt: null, leaseToken, leaseUntil },
      $inc: { attemptCount: 1 }
    },
    { returnDocument: 'after', sort: { nextAttemptAt: 1, createdAt: 1 } }
  ).select('+leaseToken +leaseUntil');
  return delivery ? { delivery, leaseToken, exhausted: false } : null;
}

async function executeClaimedDelivery(delivery, leaseToken, options, retryConfig) {
  const attemptNumber = delivery.attemptCount;
  const attemptStartedAt = new Date();
  await markAbandonedAttempt(delivery, leaseToken);

  const startedDelivery = await WebhookDelivery.findOneAndUpdate(
    { _id: delivery._id, status: 'processing', leaseToken },
    {
      $set: {
        attemptNumber,
        attemptedAt: attemptStartedAt,
        completedAt: null,
        httpStatusCode: null,
        responseTimeMs: null,
        responseBody: ''
      },
      $unset: { error: 1 },
      $push: {
        attempts: {
          attemptNumber,
          status: 'processing',
          attemptedAt: attemptStartedAt
        }
      }
    },
    { returnDocument: 'after' }
  ).select('+leaseToken');
  if (!startedDelivery) {
    return WebhookDelivery.findById(delivery._id);
  }

  await WebhookEvent.updateOne(
    { _id: delivery.eventId, userId: delivery.userId },
    { $inc: { deliveryAttemptCount: 1 } }
  );
  await WebhookEvent.updateOne(
    {
      _id: delivery.eventId,
      userId: delivery.userId,
      latestDeliveryId: delivery._id
    },
    { $set: { status: 'processing' } }
  );

  const startedAt = performance.now();
  let outcome = await attemptDelivery(delivery, options);
  outcome.responseTimeMs = Math.max(0, Math.round(performance.now() - startedAt));

  const shouldRetry = outcome.retryable && attemptNumber < delivery.maxAttempts;
  const status = outcome.succeeded
    ? 'succeeded'
    : shouldRetry
      ? 'retry_scheduled'
      : 'failed';
  const nextAttemptAt = shouldRetry
    ? new Date(Date.now() + calculateRetryDelayMs(attemptNumber, {
        baseDelayMs: retryConfig.baseDelayMs,
        maxDelayMs: retryConfig.maxDelayMs,
        random: options.random
      }))
    : null;
  const completedAt = new Date();
  const attemptSet = {
    status,
    nextAttemptAt,
    completedAt,
    httpStatusCode: outcome.httpStatusCode || null,
    responseTimeMs: outcome.responseTimeMs,
    responseBody: outcome.responseBody || '',
    'attempts.$[attempt].status': status,
    'attempts.$[attempt].completedAt': completedAt,
    'attempts.$[attempt].httpStatusCode': outcome.httpStatusCode || null,
    'attempts.$[attempt].responseTimeMs': outcome.responseTimeMs,
    'attempts.$[attempt].responseBody': outcome.responseBody || '',
    'attempts.$[attempt].error': outcome.error || null
  };
  if (outcome.error) {
    attemptSet.error = outcome.error;
  }
  const update = {
    $set: attemptSet,
    $unset: { leaseToken: 1, leaseUntil: 1 }
  };
  if (!outcome.error) {
    update.$unset.error = 1;
  }

  const updatedDelivery = await WebhookDelivery.findOneAndUpdate(
    { _id: delivery._id, status: 'processing', leaseToken },
    update,
    {
      returnDocument: 'after',
      runValidators: true,
      arrayFilters: [{ 'attempt.attemptNumber': attemptNumber }]
    }
  );
  if (!updatedDelivery) {
    return WebhookDelivery.findById(delivery._id);
  }

  await WebhookEvent.updateOne(
    {
      _id: delivery.eventId,
      userId: delivery.userId,
      latestDeliveryId: delivery._id
    },
    { $set: { status: status === 'succeeded' ? 'delivered' : status } },
    { runValidators: true }
  );
  return updatedDelivery;
}

async function attemptDelivery(delivery, options) {
  const event = await WebhookEvent.findOne({
    _id: delivery.eventId,
    userId: delivery.userId
  });
  if (!event) {
    return permanentFailure('EVENT_NOT_FOUND', 'Webhook event no longer exists');
  }

  const endpoint = await WebhookEndpoint.findOne({
    _id: delivery.endpointId,
    userId: delivery.userId,
    enabled: true
  });
  if (!endpoint) {
    return permanentFailure('ENDPOINT_DISABLED', 'Webhook endpoint is disabled');
  }

  let destination;
  try {
    destination = await (options.resolveDestination || resolveSafeDestination)(endpoint.url);
  } catch (error) {
    const sanitizedError = toSanitizedError(error);
    return {
      succeeded: false,
      retryable: isRetryableNetworkError(sanitizedError.code),
      error: sanitizedError
    };
  }

  const stillEnabled = await WebhookEndpoint.exists({
    _id: endpoint._id,
    userId: delivery.userId,
    enabled: true
  });
  if (!stillEnabled) {
    return permanentFailure('ENDPOINT_DISABLED', 'Webhook endpoint is disabled');
  }

  try {
    const response = await postJson(
      endpoint.url,
      destination,
      event.payload,
      delivery.deliveryId,
      options
    );
    const succeeded = response.statusCode >= 200 && response.statusCode < 300;
    return {
      succeeded,
      retryable: isRetryableHttpStatus(response.statusCode),
      httpStatusCode: response.statusCode,
      responseBody: response.body,
      error: succeeded
        ? undefined
        : {
            code: 'HTTP_ERROR',
            message: 'Endpoint responded with a non-success status'
          }
    };
  } catch (error) {
    const sanitizedError = toSanitizedError(error);
    return {
      succeeded: false,
      retryable: isRetryableNetworkError(sanitizedError.code),
      error: sanitizedError
    };
  }
}

function permanentFailure(code, message) {
  return { succeeded: false, retryable: false, error: { code, message } };
}

function isRetryableHttpStatus(statusCode) {
  return statusCode === 408 || statusCode === 429 || statusCode >= 500;
}

function isRetryableNetworkError(code) {
  return [
    'DNS_TIMEOUT',
    'DNS_LOOKUP_FAILED',
    'CONNECTION_TIMEOUT',
    'RESPONSE_TIMEOUT',
    'CONNECTION_FAILED',
    'NETWORK_ERROR'
  ].includes(code);
}

async function finalizeExhaustedDelivery(delivery, leaseToken) {
  const completedAt = new Date();
  const error = {
    code: 'MAX_ATTEMPTS_EXHAUSTED',
    message: 'Maximum delivery attempts reached'
  };
  const update = {
    $set: {
      status: 'failed',
      nextAttemptAt: null,
      completedAt,
      error,
      'attempts.$[attempt].status': 'failed',
      'attempts.$[attempt].completedAt': completedAt,
      'attempts.$[attempt].error': error
    },
    $unset: { leaseToken: 1, leaseUntil: 1 }
  };
  const failedDelivery = await WebhookDelivery.findOneAndUpdate(
    { _id: delivery._id, status: 'processing', leaseToken },
    update,
    {
      returnDocument: 'after',
      runValidators: true,
      arrayFilters: [{ 'attempt.attemptNumber': delivery.attemptCount }]
    }
  );
  if (failedDelivery) {
    await WebhookEvent.updateOne(
      {
        _id: delivery.eventId,
        userId: delivery.userId,
        latestDeliveryId: delivery._id
      },
      { $set: { status: 'failed' } },
      { runValidators: true }
    );
  }
  return failedDelivery || WebhookDelivery.findById(delivery._id);
}

async function markAbandonedAttempt(delivery, leaseToken) {
  const previousAttempt = delivery.attempts[delivery.attempts.length - 1];
  if (!previousAttempt || previousAttempt.status !== 'processing') {
    return;
  }
  await WebhookDelivery.updateOne(
    { _id: delivery._id, leaseToken },
    {
      $set: {
        'attempts.$[attempt].status': 'failed',
        'attempts.$[attempt].completedAt': new Date(),
        'attempts.$[attempt].error': {
          code: 'WORKER_INTERRUPTED',
          message: 'Previous attempt ended unexpectedly'
        }
      }
    },
    { arrayFilters: [{ 'attempt.attemptNumber': previousAttempt.attemptNumber }] }
  );
}

async function resolveSafeDestination(endpointUrl) {
  let url;
  try {
    url = new URL(endpointUrl);
  } catch {
    throw new DeliveryError('INVALID_DESTINATION', 'Endpoint URL is invalid');
  }

  if (
    !['http:', 'https:'].includes(url.protocol) ||
    !url.hostname ||
    url.username ||
    url.password
  ) {
    throw new DeliveryError('INVALID_DESTINATION', 'Endpoint URL is not allowed');
  }

  const hostname = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new DeliveryError('UNSAFE_DESTINATION', 'Endpoint must resolve to public addresses');
  }

  const literalFamily = isIP(hostname);
  if (literalFamily) {
    if (!isPublicAddress(hostname)) {
      throw new DeliveryError('UNSAFE_DESTINATION', 'Endpoint must resolve to public addresses');
    }
    return { address: hostname, family: literalFamily };
  }

  let lookupTimer;
  let addresses;
  try {
    addresses = await Promise.race([
      dns.lookup(hostname, { all: true, verbatim: true }),
      new Promise((resolve, reject) => {
        lookupTimer = setTimeout(
          () => reject(new DeliveryError('DNS_TIMEOUT', 'Endpoint hostname lookup timed out')),
          DNS_TIMEOUT_MS
        );
      })
    ]);
  } catch (error) {
    if (error instanceof DeliveryError) {
      throw error;
    }
    throw new DeliveryError('DNS_LOOKUP_FAILED', 'Endpoint hostname could not be resolved');
  } finally {
    clearTimeout(lookupTimer);
  }

  if (
    !Array.isArray(addresses) ||
    addresses.length === 0 ||
    addresses.length > 16 ||
    addresses.some(({ address }) => !isPublicAddress(address))
  ) {
    throw new DeliveryError('UNSAFE_DESTINATION', 'Endpoint must resolve to public addresses');
  }

  const selected = addresses[0];
  return { address: selected.address, family: selected.family };
}

function isPublicAddress(address) {
  const family = isIP(address);
  if (family === 4) {
    const octets = address.split('.').map(Number);
    const value = (((octets[0] * 256 + octets[1]) * 256 + octets[2]) * 256 + octets[3]);
    const blockedRanges = [
      [0x00000000, 8],
      [0x0a000000, 8],
      [0x64400000, 10],
      [0x7f000000, 8],
      [0xa9fe0000, 16],
      [0xac100000, 12],
      [0xc0000000, 24],
      [0xc0000200, 24],
      [0xc0586300, 24],
      [0xc0a80000, 16],
      [0xc6120000, 15],
      [0xc6336400, 24],
      [0xcb007100, 24],
      [0xe0000000, 4],
      [0xf0000000, 4]
    ];
    return !blockedRanges.some(([network, prefix]) => {
      const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
      return (value & mask) === (network & mask);
    });
  }

  if (family !== 6) {
    return false;
  }

  const groups = parseIpv6Groups(address);
  if (!groups) {
    return false;
  }

  if (
    groups.slice(0, 5).every((group) => group === 0) &&
    groups[5] === 0xffff
  ) {
    const mappedAddress = groups.slice(6).map((group) => [
      (group >> 8) & 0xff,
      group & 0xff
    ]).flat().join('.');
    return isPublicAddress(mappedAddress);
  }

  const first = groups[0];
  if ((first & 0xe000) !== 0x2000) {
    return false;
  }

  const second = groups[1];
  const isDocumentation = first === 0x2001 && second === 0x0db8;
  const isSpecial2001 = first === 0x2001 && second <= 0x01ff;
  const isSixToFour = first === 0x2002;
  const isDocumentation3fff = first === 0x3fff && (second & 0xfff0) === 0;
  return !(isDocumentation || isSpecial2001 || isSixToFour || isDocumentation3fff);
}

function parseIpv6Groups(address) {
  let value = address.toLowerCase();
  if (value.includes('%')) {
    return null;
  }

  if (value.includes('.')) {
    const separator = value.lastIndexOf(':');
    if (separator < 0) {
      return null;
    }
    const ipv4 = value.slice(separator + 1);
    if (isIP(ipv4) !== 4) {
      return null;
    }
    const octets = ipv4.split('.').map(Number);
    const groups = [
      ((octets[0] << 8) | octets[1]),
      ((octets[2] << 8) | octets[3])
    ];
    value = `${value.slice(0, separator)}:${groups.map((group) => group.toString(16)).join(':')}`;
  }

  const halves = value.split('::');
  if (halves.length > 2) {
    return null;
  }
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - left.length - right.length;
  if ((halves.length === 1 && missing !== 0) || (halves.length === 2 && missing < 1)) {
    return null;
  }

  const groups = [...left, ...Array(missing).fill('0'), ...right];
  if (groups.length !== 8 || groups.some((group) => !/^[0-9a-f]{1,4}$/.test(group))) {
    return null;
  }
  return groups.map((group) => parseInt(group, 16));
}

function postJson(endpointUrl, destination, payload, deliveryId, options = {}) {
  const url = new URL(endpointUrl);
  const client = url.protocol === 'https:' ? https : http;
  const body = Buffer.from(JSON.stringify(payload));
  const requestOptions = {
    method: 'POST',
    agent: false,
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': body.length,
      'Accept': 'application/json',
      'X-HookGuard-Delivery-Id': deliveryId
    },
    lookup(hostname, lookupOptions, callback) {
      const expectedHostname = url.hostname.replace(/^\[|\]$/g, '');
      if (hostname.toLowerCase() !== expectedHostname.toLowerCase()) {
        callback(new DeliveryError('UNSAFE_DESTINATION', 'Connection hostname changed'));
        return;
      }
      if (lookupOptions && lookupOptions.all) {
        callback(null, [{ address: destination.address, family: destination.family }]);
      } else {
        callback(null, destination.address, destination.family);
      }
    }
  };

  return new Promise((resolve, reject) => {
    let settled = false;
    let connectionTimer;
    let responseTimer;
    const request = client.request(url, requestOptions);
    const clearTimers = () => {
      clearTimeout(connectionTimer);
      clearTimeout(responseTimer);
    };
    const fail = (error) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimers();
      request.destroy();
      reject(error);
    };

    request.once('socket', (socket) => {
      const secureConnection = url.protocol === 'https:';
      const connectedEvent = secureConnection ? 'secureConnect' : 'connect';
      connectionTimer = setTimeout(
        () => fail(new DeliveryError('CONNECTION_TIMEOUT', 'Endpoint connection timed out')),
        options.connectionTimeoutMs || CONNECTION_TIMEOUT_MS
      );
      const onConnected = () => {
        clearTimeout(connectionTimer);
        responseTimer = setTimeout(
          () => fail(new DeliveryError('RESPONSE_TIMEOUT', 'Endpoint response timed out')),
          options.responseTimeoutMs || RESPONSE_TIMEOUT_MS
        );
      };
      const isConnecting = secureConnection ? socket.secureConnecting : socket.connecting;
      if (isConnecting) {
        socket.once(connectedEvent, onConnected);
      } else {
        onConnected();
      }
    });

    request.once('error', (error) => {
      fail(error);
    });

    request.once('response', (response) => {
      const chunks = [];
      let storedBytes = 0;
      response.on('data', (chunk) => {
        if (storedBytes >= MAX_RESPONSE_BODY_BYTES) {
          return;
        }
        const remaining = MAX_RESPONSE_BODY_BYTES - storedBytes;
        const boundedChunk = chunk.subarray(0, remaining);
        chunks.push(boundedChunk);
        storedBytes += boundedChunk.length;
      });
      response.once('aborted', () => {
        fail(new DeliveryError('CONNECTION_FAILED', 'Endpoint response ended unexpectedly'));
      });
      response.once('error', (error) => {
        fail(error);
      });
      response.once('end', () => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimers();
        const responseBody = Buffer.concat(chunks).toString('utf8')
          .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
        resolve({ statusCode: response.statusCode || 0, body: responseBody });
      });
    });

    request.end(body);
  });
}

function toSanitizedError(error) {
  if (error instanceof DeliveryError) {
    return { code: error.code, message: error.message };
  }
  if (error && ['ENOTFOUND', 'EAI_AGAIN'].includes(error.code)) {
    return { code: 'DNS_LOOKUP_FAILED', message: 'Endpoint hostname could not be resolved' };
  }
  if (error && ['CERT_HAS_EXPIRED', 'CERT_NOT_YET_VALID', 'DEPTH_ZERO_SELF_SIGNED_CERT',
    'ERR_TLS_CERT_ALTNAME_INVALID', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE'].includes(error.code)) {
    return { code: 'TLS_ERROR', message: 'Secure connection to endpoint failed' };
  }
  if (error && ['ECONNREFUSED', 'ECONNRESET', 'EHOSTUNREACH', 'ENETUNREACH'].includes(error.code)) {
    return { code: 'CONNECTION_FAILED', message: 'Could not connect to endpoint' };
  }
  return { code: 'NETWORK_ERROR', message: 'Webhook delivery request failed' };
}

module.exports = {
  triggerWebhookDelivery,
  processDeliveryById,
  processPendingDeliveries,
  getRetryConfig,
  calculateRetryDelayMs,
  resolveSafeDestination,
  isPublicAddress
};
