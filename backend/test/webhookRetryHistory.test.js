const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const request = require('supertest');

process.env.JWT_SECRET = 'phase-six-test-secret-at-least-32-bytes';
process.env.JWT_EXPIRES_IN = '1h';

const app = require('../src/app');
const User = require('../src/models/User');
const WebhookEndpoint = require('../src/models/WebhookEndpoint');
const WebhookEvent = require('../src/models/WebhookEvent');
const WebhookDelivery = require('../src/models/WebhookDelivery');
const {
  triggerWebhookDelivery,
  processDeliveryById,
  processPendingDeliveries,
  calculateRetryDelayMs,
  getRetryConfig
} = require('../src/services/webhookDeliveryService');
const {
  prepareWebhookDeliveryStorage
} = require('../src/services/webhookDeliveryMigrationService');
const databaseName = `hookguard_retry_test_${process.pid}_${Date.now()}`;
const testRetryConfig = {
  maxAttempts: 3,
  baseDelayMs: 100,
  maxDelayMs: 1000,
  pollIntervalMs: 1000,
  leaseDurationMs: 30000
};

test.before(async () => {
  await mongoose.connect('mongodb://127.0.0.1:27017', { dbName: databaseName });
  await Promise.all([
    User.init(),
    WebhookEndpoint.init(),
    WebhookEvent.init(),
    WebhookDelivery.init()
  ]);
});

test.beforeEach(async () => {
  await Promise.all([
    WebhookDelivery.deleteMany({}),
    WebhookEvent.deleteMany({}),
    WebhookEndpoint.deleteMany({}),
    User.deleteMany({})
  ]);
});

test.after(async () => {
  try {
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
    }
  } finally {
    await mongoose.disconnect();
  }
});

test('HTTP 500 is retried and then recorded as successful', async () => {
  let requestCount = 0;
  const server = await startServer((req, res) => {
    requestCount += 1;
    res.writeHead(requestCount === 1 ? 500 : 204);
    res.end();
  });

  try {
    const fixture = await createFixture(serverUrl(server));
    const delivery = await triggerWebhookDelivery(fixture.event.id, fixture.user.id, {
      ...deliveryOptions(),
      retryConfig: testRetryConfig,
      random: () => 0
    });

    assert.equal(delivery.status, 'retry_scheduled');
    assert.equal(delivery.attemptCount, 1);
    assert.ok(delivery.nextAttemptAt > new Date());

    await makeRetryDue(delivery.id);
    assert.equal(
      await processPendingDeliveries({
        ...deliveryOptions(),
        retryConfig: testRetryConfig,
        random: () => 0
      }),
      1
    );

    const completed = await WebhookDelivery.findById(delivery.id);
    assert.equal(requestCount, 2);
    assert.equal(completed.status, 'succeeded');
    assert.equal(completed.attemptCount, 2);
    assert.deepEqual(completed.attempts.map((attempt) => attempt.status), [
      'retry_scheduled',
      'succeeded'
    ]);
    assert.equal((await WebhookEvent.findById(fixture.event.id)).status, 'delivered');
  } finally {
    await stopServer(server);
  }
});

test('response timeout is retried when the next response succeeds', async () => {
  let requestCount = 0;
  const server = await startServer((req, res) => {
    requestCount += 1;
    if (requestCount > 1) {
      res.writeHead(200);
      res.end('ok');
    }
  });

  try {
    const fixture = await createFixture(serverUrl(server));
    const options = {
      ...deliveryOptions(),
      responseTimeoutMs: 100,
      retryConfig: testRetryConfig,
      random: () => 0
    };
    const delivery = await triggerWebhookDelivery(fixture.event.id, fixture.user.id, options);
    assert.equal(delivery.status, 'retry_scheduled');
    assert.equal(delivery.error.code, 'RESPONSE_TIMEOUT');

    await makeRetryDue(delivery.id);
    await processPendingDeliveries(options);

    const completed = await WebhookDelivery.findById(delivery.id);
    assert.equal(requestCount, 2);
    assert.equal(completed.status, 'succeeded');
    assert.equal(completed.attemptCount, 2);
  } finally {
    await stopServer(server);
  }
});

test('permanent HTTP 400 responses are not retried', async () => {
  let requestCount = 0;
  const server = await startServer((req, res) => {
    requestCount += 1;
    res.writeHead(400);
    res.end('invalid');
  });

  try {
    const fixture = await createFixture(serverUrl(server));
    const delivery = await triggerWebhookDelivery(fixture.event.id, fixture.user.id, {
      ...deliveryOptions(),
      retryConfig: testRetryConfig
    });

    assert.equal(delivery.status, 'failed');
    assert.equal(delivery.httpStatusCode, 400);
    assert.equal(delivery.attemptCount, 1);
    assert.equal(delivery.nextAttemptAt, null);
    assert.equal(await processPendingDeliveries({ retryConfig: testRetryConfig }), 0);
    assert.equal(requestCount, 1);
  } finally {
    await stopServer(server);
  }
});

test('HTTP 408 and 429 responses are retryable', async () => {
  for (const statusCode of [408, 429]) {
    const server = await startServer((req, res) => {
      res.writeHead(statusCode);
      res.end('temporary');
    });

    try {
      const fixture = await createFixture(serverUrl(server));
      const delivery = await triggerWebhookDelivery(fixture.event.id, fixture.user.id, {
        ...deliveryOptions(),
        retryConfig: testRetryConfig,
        random: () => 0
      });

      assert.equal(delivery.status, 'retry_scheduled');
      assert.equal(delivery.httpStatusCode, statusCode);
      assert.equal(delivery.attemptCount, 1);
    } finally {
      await stopServer(server);
    }
  }
});

test('successful deliveries are terminal and never retried', async () => {
  let requestCount = 0;
  const server = await startServer((req, res) => {
    requestCount += 1;
    res.writeHead(200);
    res.end('ok');
  });

  try {
    const fixture = await createFixture(serverUrl(server));
    const delivery = await triggerWebhookDelivery(fixture.event.id, fixture.user.id, {
      ...deliveryOptions(),
      retryConfig: testRetryConfig
    });
    assert.equal(delivery.status, 'succeeded');
    assert.equal(await processPendingDeliveries({ retryConfig: testRetryConfig }), 0);
    assert.equal(requestCount, 1);
  } finally {
    await stopServer(server);
  }
});

test('maximum attempts are enforced across retry jobs', async () => {
  let requestCount = 0;
  const server = await startServer((req, res) => {
    requestCount += 1;
    res.writeHead(503);
    res.end('unavailable');
  });
  const retryConfig = { ...testRetryConfig, maxAttempts: 2 };

  try {
    const fixture = await createFixture(serverUrl(server));
    const delivery = await triggerWebhookDelivery(fixture.event.id, fixture.user.id, {
      ...deliveryOptions(),
      retryConfig,
      random: () => 0
    });
    assert.equal(delivery.status, 'retry_scheduled');

    await makeRetryDue(delivery.id);
    await processPendingDeliveries({
      ...deliveryOptions(),
      retryConfig,
      random: () => 0
    });

    const exhausted = await WebhookDelivery.findById(delivery.id);
    assert.equal(exhausted.status, 'failed');
    assert.equal(exhausted.attemptCount, 2);
    assert.equal(exhausted.nextAttemptAt, null);
    assert.equal(requestCount, 2);
    assert.equal(await processPendingDeliveries({ retryConfig }), 0);
    assert.equal(requestCount, 2);
  } finally {
    await stopServer(server);
  }
});

test('exponential retry delay is capped and includes jitter', () => {
  assert.equal(
    calculateRetryDelayMs(1, { baseDelayMs: 100, maxDelayMs: 1000, random: () => 0 }),
    50
  );
  assert.equal(
    calculateRetryDelayMs(2, { baseDelayMs: 100, maxDelayMs: 1000, random: () => 1 }),
    200
  );
  assert.equal(
    calculateRetryDelayMs(8, { baseDelayMs: 100, maxDelayMs: 500, random: () => 1 }),
    500
  );
});

test('retry settings are read from validated environment values', () => {
  const config = getRetryConfig({
    WEBHOOK_MAX_ATTEMPTS: '4',
    WEBHOOK_RETRY_BASE_DELAY_MS: '250',
    WEBHOOK_RETRY_MAX_DELAY_MS: '2000',
    WEBHOOK_WORKER_POLL_INTERVAL_MS: '500',
    WEBHOOK_DELIVERY_LEASE_MS: '30000'
  });
  assert.equal(config.maxAttempts, 4);
  assert.equal(config.baseDelayMs, 250);
  assert.equal(config.maxDelayMs, 2000);
  assert.throws(
    () => getRetryConfig({ WEBHOOK_MAX_ATTEMPTS: '0' }),
    { code: 'WEBHOOK_RETRY_CONFIGURATION' }
  );
});

test('only one concurrent worker can claim and send a delivery', async () => {
  let requestCount = 0;
  const server = await startServer((req, res) => {
    requestCount += 1;
    setTimeout(() => {
      res.writeHead(200);
      res.end('ok');
    }, 100);
  });

  try {
    const fixture = await createFixture(serverUrl(server));
    const delivery = await createPendingDelivery(fixture);
    const options = {
      ...deliveryOptions(),
      retryConfig: testRetryConfig
    };

    await Promise.all([
      processDeliveryById(delivery.id, options),
      processDeliveryById(delivery.id, options)
    ]);
    const completed = await WebhookDelivery.findById(delivery.id);
    assert.equal(requestCount, 1);
    assert.equal(completed.status, 'succeeded');
    assert.equal(completed.attemptCount, 1);
  } finally {
    await stopServer(server);
  }
});

test('expired processing work is recovered after a worker crash', async () => {
  let requestCount = 0;
  const server = await startServer((req, res) => {
    requestCount += 1;
    res.writeHead(200);
    res.end('recovered');
  });

  try {
    const fixture = await createFixture(serverUrl(server));
    const delivery = await createPendingDelivery(fixture, {
      status: 'processing',
      attemptNumber: 1,
      attemptCount: 1,
      leaseToken: 'expired-worker',
      leaseUntil: new Date(Date.now() - 1000),
      nextAttemptAt: null,
      attempts: [{
        attemptNumber: 1,
        status: 'processing',
        attemptedAt: new Date(Date.now() - 5000)
      }]
    });

    await processPendingDeliveries({
      ...deliveryOptions(),
      retryConfig: testRetryConfig
    });

    const recovered = await WebhookDelivery.findById(delivery.id);
    assert.equal(requestCount, 1);
    assert.equal(recovered.status, 'succeeded');
    assert.equal(recovered.attemptCount, 2);
    assert.deepEqual(recovered.attempts.map((attempt) => attempt.status), [
      'failed',
      'succeeded'
    ]);
  } finally {
    await stopServer(server);
  }
});

test('delivery history is paginated, filtered, sanitized, and owner-scoped', async () => {
  const owner = await registerAndLogin('History owner', 'history-owner@example.com');
  const otherUser = await registerAndLogin('History other', 'history-other@example.com');
  const ownerEndpoint = await createEndpoint(owner.id);
  const otherEndpoint = await createEndpoint(otherUser.id);
  const ownerEvent = await createEvent(owner.id, ownerEndpoint.id);
  const otherEvent = await createEvent(otherUser.id, otherEndpoint.id);

  const succeeded = await createHistoryRecord(owner, ownerEndpoint, ownerEvent, 'succeeded');
  await createHistoryRecord(owner, ownerEndpoint, ownerEvent, 'failed');
  await createHistoryRecord(owner, ownerEndpoint, ownerEvent, 'failed');
  await createHistoryRecord(otherUser, otherEndpoint, otherEvent, 'failed');

  const firstPage = await request(app)
    .get('/api/deliveries?page=1&limit=2')
    .set('Authorization', `Bearer ${owner.token}`);
  assert.equal(firstPage.status, 200);
  assert.equal(firstPage.body.data.length, 2);
  assert.deepEqual(firstPage.body.meta, { page: 1, limit: 2, total: 3, pages: 2 });
  assert.equal('responseBody' in firstPage.body.data[0], false);
  assert.equal('userId' in firstPage.body.data[0], false);

  const filtered = await request(app)
    .get(`/api/deliveries?status=failed&endpointId=${ownerEndpoint.id}`)
    .set('Authorization', `Bearer ${owner.token}`);
  assert.equal(filtered.status, 200);
  assert.equal(filtered.body.meta.total, 2);
  assert.ok(filtered.body.data.every((delivery) => delivery.status === 'failed'));

  const details = await request(app)
    .get(`/api/deliveries/${succeeded.deliveryId}`)
    .set('Authorization', `Bearer ${owner.token}`);
  assert.equal(details.status, 200);
  assert.equal(details.body.data.status, 'succeeded');
  assert.equal('responseBody' in details.body.data, false);
  assert.equal(JSON.stringify(details.body).includes('secret response'), false);

  const detailsByRecordId = await request(app)
    .get(`/api/deliveries/${succeeded.id}`)
    .set('Authorization', `Bearer ${owner.token}`);
  assert.equal(detailsByRecordId.status, 200);
  assert.equal(detailsByRecordId.body.data.deliveryId, succeeded.deliveryId);

  const crossUser = await request(app)
    .get(`/api/deliveries/${succeeded.deliveryId}`)
    .set('Authorization', `Bearer ${otherUser.token}`);
  assert.equal(crossUser.status, 404);

  const otherList = await request(app)
    .get('/api/deliveries')
    .set('Authorization', `Bearer ${otherUser.token}`);
  assert.equal(otherList.body.meta.total, 1);

  const missingAuth = await request(app).get('/api/deliveries');
  assert.equal(missingAuth.status, 401);
});

test('startup migration removes the old per-attempt unique index and normalizes records', async () => {
  const fixture = await createFixture('https://hooks.example.com/events');
  await WebhookDelivery.collection.createIndex(
    { eventId: 1, attemptNumber: 1 },
    { unique: true, name: 'eventId_1_attemptNumber_1' }
  );
  const attemptedAt = new Date(Date.now() - 1000);
  const deliveryId = randomUUID();
  await WebhookDelivery.collection.insertOne({
    deliveryId,
    userId: new mongoose.Types.ObjectId(fixture.user.id),
    endpointId: new mongoose.Types.ObjectId(fixture.endpoint.id),
    eventId: new mongoose.Types.ObjectId(fixture.event.id),
    attemptNumber: 7,
    status: 'failed',
    httpStatusCode: 503,
    responseTimeMs: 120,
    responseBody: 'temporary failure',
    attemptedAt,
    completedAt: attemptedAt
  });

  await prepareWebhookDeliveryStorage(testRetryConfig);

  const indexes = await WebhookDelivery.collection.indexes();
  assert.equal(
    indexes.some((index) => index.name === 'eventId_1_attemptNumber_1'),
    false
  );
  const migrated = await WebhookDelivery.findOne({ deliveryId });
  assert.equal(migrated.attemptNumber, 1);
  assert.equal(migrated.attemptCount, 1);
  assert.equal(migrated.maxAttempts, testRetryConfig.maxAttempts);
  assert.equal(migrated.attempts.length, 1);
  assert.equal(migrated.attempts[0].status, 'failed');
});

async function createFixture(url) {
  const suffix = `${process.pid}-${Date.now()}-${Math.random()}`;
  const user = await User.create({
    name: 'Retry test user',
    email: `retry-${suffix}@example.com`,
    password: 'a sufficiently long password'
  });
  const endpoint = await WebhookEndpoint.create({
    userId: user.id,
    name: 'Retry test endpoint',
    url
  });
  const event = await createEvent(user.id, endpoint.id);
  return { user, endpoint, event };
}

async function createPendingDelivery(fixture, overrides = {}) {
  const delivery = await WebhookDelivery.create({
    deliveryId: randomUUID(),
    userId: fixture.user.id,
    endpointId: fixture.endpoint.id,
    eventId: fixture.event.id,
    maxAttempts: testRetryConfig.maxAttempts,
    status: 'pending',
    nextAttemptAt: new Date(),
    ...overrides
  });
  await WebhookEvent.updateOne(
    { _id: fixture.event.id },
    { $set: { status: 'pending', latestDeliveryId: delivery.id } }
  );
  return delivery;
}

async function createEvent(userId, endpointId) {
  return WebhookEvent.create({
    userId,
    endpointId,
    eventType: 'order.created',
    payload: { orderId: 'history-test-order' }
  });
}

async function createEndpoint(userId) {
  return WebhookEndpoint.create({
    userId,
    name: 'History endpoint',
    url: 'https://hooks.example.com/events'
  });
}

async function createHistoryRecord(user, endpoint, event, status) {
  const now = new Date();
  return WebhookDelivery.create({
    deliveryId: randomUUID(),
    userId: user.id,
    endpointId: endpoint.id,
    eventId: event.id,
    attemptNumber: 1,
    attemptCount: 1,
    maxAttempts: 3,
    status,
    nextAttemptAt: null,
    attemptedAt: now,
    completedAt: now,
    responseBody: 'secret response',
    attempts: [{
      attemptNumber: 1,
      status,
      attemptedAt: now,
      completedAt: now,
      responseBody: 'secret response'
    }]
  });
}

async function registerAndLogin(name, email) {
  const password = 'a sufficiently long test password';
  const registration = await request(app).post('/api/auth/register').send({
    name,
    email,
    password
  });
  assert.equal(registration.status, 201);
  const login = await request(app).post('/api/auth/login').send({ email, password });
  assert.equal(login.status, 200);
  return { id: registration.body.data.user.id, token: login.body.data.token };
}

function deliveryOptions() {
  return { resolveDestination: async () => ({ address: '127.0.0.1', family: 4 }) };
}

function makeRetryDue(deliveryId) {
  return WebhookDelivery.updateOne(
    { _id: deliveryId },
    { $set: { nextAttemptAt: new Date(Date.now() - 1) } }
  );
}

function startServer(handler) {
  const server = http.createServer(handler);
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.removeListener('error', reject);
      resolve(server);
    });
  });
}

function serverUrl(server) {
  return `http://127.0.0.1:${server.address().port}/hook`;
}

function stopServer(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
    server.closeAllConnections();
  });
}
