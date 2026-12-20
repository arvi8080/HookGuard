const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const request = require('supertest');

process.env.JWT_SECRET = 'phase-five-test-secret-at-least-32-bytes';
process.env.JWT_EXPIRES_IN = '1h';

const app = require('../src/app');
const User = require('../src/models/User');
const WebhookEndpoint = require('../src/models/WebhookEndpoint');
const WebhookEvent = require('../src/models/WebhookEvent');
const WebhookDelivery = require('../src/models/WebhookDelivery');
const {
  triggerWebhookDelivery,
  resolveSafeDestination,
  isPublicAddress
} = require('../src/services/webhookDeliveryService');
const databaseName = `hookguard_delivery_test_${process.pid}_${Date.now()}`;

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

test('delivery sends JSON with an identifier and records a real 2xx response', async () => {
  let received;
  const server = await startServer((req, res) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      received = {
        method: req.method,
        path: req.url,
        contentType: req.headers['content-type'],
        deliveryId: req.headers['x-hookguard-delivery-id'],
        payload: JSON.parse(Buffer.concat(chunks).toString('utf8'))
      };
      res.writeHead(202, { 'Content-Type': 'text/plain' });
      res.end('accepted');
    });
  });

  try {
    const fixture = await createFixture(serverUrl(server));
    const delivery = await triggerWebhookDelivery(fixture.event.id, fixture.user.id, {
      resolveDestination: localDestination
    });

    assert.deepEqual(received, {
      method: 'POST',
      path: '/hook',
      contentType: 'application/json',
      deliveryId: delivery.deliveryId,
      payload: fixture.event.payload
    });
    assert.equal(delivery.status, 'succeeded');
    assert.equal(delivery.httpStatusCode, 202);
    assert.equal(delivery.attemptNumber, 1);
    assert.equal(delivery.responseBody, 'accepted');
    assert.ok(delivery.responseTimeMs >= 0);
    assert.ok(delivery.attemptedAt);
    assert.ok(delivery.completedAt);

    const updatedEvent = await WebhookEvent.findById(fixture.event.id).select(
      '+deliveryAttemptCount'
    );
    assert.equal(updatedEvent.status, 'delivered');
    assert.equal(updatedEvent.deliveryAttemptCount, 1);
  } finally {
    await stopServer(server);
  }
});

test('HTTP 5xx responses schedule a retry and response storage is capped', async () => {
  const server = await startServer((req, res) => {
    res.writeHead(503, { 'Content-Type': 'text/plain' });
    res.end('x'.repeat(10_000));
  });

  try {
    const fixture = await createFixture(serverUrl(server));
    const delivery = await triggerWebhookDelivery(fixture.event.id, fixture.user.id, {
      resolveDestination: localDestination
    });

    assert.equal(delivery.status, 'retry_scheduled');
    assert.equal(delivery.httpStatusCode, 503);
    assert.equal(delivery.error.code, 'HTTP_ERROR');
    assert.ok(Buffer.byteLength(delivery.responseBody, 'utf8') <= 2048);
    assert.equal((await WebhookEvent.findById(fixture.event.id)).status, 'retry_scheduled');
  } finally {
    await stopServer(server);
  }
});

test('response timeout schedules a retry with a sanitized error', async () => {
  const server = await startServer(() => {});

  try {
    const fixture = await createFixture(serverUrl(server));
    const delivery = await triggerWebhookDelivery(fixture.event.id, fixture.user.id, {
      resolveDestination: localDestination,
      responseTimeoutMs: 100
    });

    assert.equal(delivery.status, 'retry_scheduled');
    assert.equal(delivery.httpStatusCode, null);
    assert.equal(delivery.error.code, 'RESPONSE_TIMEOUT');
    assert.equal(delivery.error.message, 'Endpoint response timed out');
    assert.equal((await WebhookEvent.findById(fixture.event.id)).status, 'retry_scheduled');
  } finally {
    await stopServer(server);
  }
});

test('connection failures schedule a retry without claiming delivery success', async () => {
  const server = await startServer(() => {});
  const url = serverUrl(server);
  await stopServer(server);

  const fixture = await createFixture(url);
  const delivery = await triggerWebhookDelivery(fixture.event.id, fixture.user.id, {
    resolveDestination: localDestination
  });

  assert.equal(delivery.status, 'retry_scheduled');
  assert.equal(delivery.httpStatusCode, null);
  assert.equal(delivery.error.code, 'CONNECTION_FAILED');
  assert.equal((await WebhookEvent.findById(fixture.event.id)).status, 'retry_scheduled');
});

test('redirect responses are not followed', async () => {
  let requestCount = 0;
  const server = await startServer((req, res) => {
    requestCount += 1;
    res.writeHead(302, { Location: 'http://127.0.0.1:1/private' });
    res.end();
  });

  try {
    const fixture = await createFixture(serverUrl(server));
    const delivery = await triggerWebhookDelivery(fixture.event.id, fixture.user.id, {
      resolveDestination: localDestination
    });

    assert.equal(requestCount, 1);
    assert.equal(delivery.status, 'failed');
    assert.equal(delivery.httpStatusCode, 302);
    assert.equal(delivery.error.code, 'HTTP_ERROR');
  } finally {
    await stopServer(server);
  }
});

test('SSRF checks reject local and metadata addresses and mixed DNS answers', async () => {
  for (const address of [
    '127.0.0.1',
    '10.0.0.1',
    '169.254.169.254',
    '100.100.100.200',
    '::1',
    'fe80::1',
    'fc00::1',
    '::ffff:127.0.0.1'
  ]) {
    assert.equal(isPublicAddress(address), false, `${address} must be blocked`);
  }
  assert.equal(isPublicAddress('93.184.216.34'), true);

  await assert.rejects(
    resolveSafeDestination('http://127.0.0.1/hook'),
    { code: 'UNSAFE_DESTINATION' }
  );
  await assert.rejects(
    resolveSafeDestination('http://169.254.169.254/latest/meta-data/'),
    { code: 'UNSAFE_DESTINATION' }
  );

  const dnsPromises = require('node:dns').promises;
  const originalLookup = dnsPromises.lookup;
  dnsPromises.lookup = async () => [
    { address: '93.184.216.34', family: 4 },
    { address: '10.0.0.1', family: 4 }
  ];
  try {
    await assert.rejects(
      resolveSafeDestination('https://rebinding-test.example/hook'),
      { code: 'UNSAFE_DESTINATION' }
    );
  } finally {
    dnsPromises.lookup = originalLookup;
  }
});

test('delivery API requires authentication and hides other users events and disabled endpoints', async () => {
  const owner = await registerAndLogin('Delivery owner', 'delivery-owner@example.com');
  const otherUser = await registerAndLogin('Other user', 'delivery-other@example.com');
  const endpoint = await WebhookEndpoint.create({
    userId: owner.id,
    name: 'Owner endpoint',
    url: 'http://127.0.0.1:8080/hook'
  });
  const event = await WebhookEvent.create({
    userId: owner.id,
    endpointId: endpoint.id,
    eventType: 'order.created',
    payload: { orderId: 'private-test-data' }
  });

  const missingAuth = await request(app).post(`/api/events/${event.id}/deliver`);
  assert.equal(missingAuth.status, 401);

  const crossUser = await request(app)
    .post(`/api/events/${event.id}/deliver`)
    .set('Authorization', `Bearer ${otherUser.token}`);
  assert.equal(crossUser.status, 404);
  assert.equal(crossUser.body.error.code, 'EVENT_NOT_FOUND');

  const blockedDestination = await request(app)
    .post(`/api/events/${event.id}/deliver`)
    .set('Authorization', `Bearer ${owner.token}`);
  assert.equal(blockedDestination.status, 200);
  assert.equal(blockedDestination.body.data.status, 'failed');
  assert.equal(blockedDestination.body.data.error.code, 'UNSAFE_DESTINATION');
  assert.equal('responseBody' in blockedDestination.body.data, false);
  assert.equal(JSON.stringify(blockedDestination.body).includes('private-test-data'), false);

  endpoint.enabled = false;
  await endpoint.save();
  const disabled = await request(app)
    .post(`/api/events/${event.id}/deliver`)
    .set('Authorization', `Bearer ${owner.token}`);
  assert.equal(disabled.status, 404);
  assert.equal(disabled.body.error.code, 'ENDPOINT_NOT_FOUND');
  assert.equal(await WebhookDelivery.countDocuments({}), 1);
});

async function createFixture(url) {
  const suffix = `${process.pid}-${Date.now()}-${Math.random()}`;
  const user = await User.create({
    name: 'Delivery test user',
    email: `delivery-${suffix}@example.com`,
    password: 'a sufficiently long password'
  });
  const endpoint = await WebhookEndpoint.create({
    userId: user.id,
    name: 'Test endpoint',
    url
  });
  const event = await WebhookEvent.create({
    userId: user.id,
    endpointId: endpoint.id,
    eventType: 'order.created',
    payload: { orderId: 'order-test-1' }
  });
  return { user, endpoint, event };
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

function localDestination() {
  return Promise.resolve({ address: '127.0.0.1', family: 4 });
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
