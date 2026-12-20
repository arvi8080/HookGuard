const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const request = require('supertest');

process.env.JWT_SECRET = 'phase-four-test-secret-at-least-32-bytes';
process.env.JWT_EXPIRES_IN = '1h';

const app = require('../src/app');
const User = require('../src/models/User');
const WebhookEndpoint = require('../src/models/WebhookEndpoint');
const WebhookEvent = require('../src/models/WebhookEvent');
const databaseName = `hookguard_events_test_${process.pid}_${Date.now()}`;

test.before(async () => {
  await mongoose.connect('mongodb://127.0.0.1:27017', { dbName: databaseName });
  await Promise.all([User.init(), WebhookEndpoint.init(), WebhookEvent.init()]);
});

test.beforeEach(async () => {
  await Promise.all([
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

test('events can be created, validated, paginated, and accessed only by their owner', async () => {
  const owner = await registerAndLogin('Event owner', 'event-owner@example.com');
  const otherUser = await registerAndLogin('Other user', 'event-other@example.com');
  const endpoint = await createEndpoint(owner.token, 'Owner endpoint');
  const otherEndpoint = await createEndpoint(otherUser.token, 'Other endpoint');

  const first = await createEvent(owner.token, endpoint.body.data.id, 'order.created', { orderId: 1 });
  assert.equal(first.status, 201);
  assert.equal(first.body.data.eventType, 'order.created');
  assert.deepEqual(first.body.data.payload, { orderId: 1 });
  assert.equal(first.body.data.status, 'received');
  assert.ok(first.body.data.createdAt);

  const storedEvent = await WebhookEvent.findById(first.body.data.id);
  assert.equal(storedEvent.userId.toString(), owner.id);
  assert.equal(storedEvent.endpointId.toString(), endpoint.body.data.id);

  const invalidType = await createEvent(
    owner.token,
    endpoint.body.data.id,
    'order.deleted',
    { orderId: 2 }
  );
  assert.equal(invalidType.status, 400);
  assert.equal(invalidType.body.error.code, 'VALIDATION_ERROR');
  assert.ok(invalidType.body.error.details.some((error) => error.field === 'eventType'));

  const invalidPayload = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${owner.token}`)
    .send({ endpointId: endpoint.body.data.id, eventType: 'order.updated', payload: [] });
  assert.equal(invalidPayload.status, 400);
  assert.ok(invalidPayload.body.error.details.some((error) => error.field === 'payload'));

  const invalidEndpointId = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${owner.token}`)
    .send({ endpointId: 'not-an-id', eventType: 'order.updated', payload: {} });
  assert.equal(invalidEndpointId.status, 400);
  assert.ok(invalidEndpointId.body.error.details.some((error) => error.field === 'endpointId'));

  const endpointNotOwned = await createEvent(
    owner.token,
    otherEndpoint.body.data.id,
    'order.created',
    { orderId: 3 }
  );
  assert.equal(endpointNotOwned.status, 404);
  assert.equal(endpointNotOwned.body.error.code, 'ENDPOINT_NOT_FOUND');

  const disabledEndpoint = await request(app)
    .patch(`/api/webhooks/${endpoint.body.data.id}`)
    .set('Authorization', `Bearer ${owner.token}`)
    .send({ enabled: false });
  assert.equal(disabledEndpoint.status, 200);
  const disabledEndpointEvent = await createEvent(
    owner.token,
    endpoint.body.data.id,
    'order.created',
    { orderId: 4 }
  );
  assert.equal(disabledEndpointEvent.status, 404);

  const spoofedFields = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${owner.token}`)
    .send({
      endpointId: endpoint.body.data.id,
      eventType: 'order.created',
      payload: {},
      userId: otherUser.id,
      status: 'delivered'
    });
  assert.equal(spoofedFields.status, 400);
  assert.equal(spoofedFields.body.error.code, 'VALIDATION_ERROR');

  const secondEndpoint = await createEndpoint(owner.token, 'Second owner endpoint');
  const second = await createEvent(
    owner.token,
    secondEndpoint.body.data.id,
    'payment.completed',
    { paymentId: 2 }
  );
  const third = await createEvent(
    owner.token,
    secondEndpoint.body.data.id,
    'user.registered',
    { userId: 'customer-3' }
  );
  assert.equal(second.status, 201);
  assert.equal(third.status, 201);

  const firstPage = await request(app)
    .get('/api/events?page=1&limit=2')
    .set('Authorization', `Bearer ${owner.token}`);
  assert.equal(firstPage.status, 200);
  assert.equal(firstPage.body.data.length, 2);
  assert.deepEqual(firstPage.body.meta, { page: 1, limit: 2, total: 3, pages: 2 });
  assert.equal(firstPage.body.data.some((event) => event.id === first.body.data.id), false);

  const secondPage = await request(app)
    .get('/api/events?page=2&limit=2')
    .set('Authorization', `Bearer ${owner.token}`);
  assert.equal(secondPage.status, 200);
  assert.equal(secondPage.body.data.length, 1);
  assert.equal(secondPage.body.data[0].id, first.body.data.id);

  const ownerDetails = await request(app)
    .get(`/api/events/${first.body.data.id}`)
    .set('Authorization', `Bearer ${owner.token}`);
  assert.equal(ownerDetails.status, 200);
  assert.equal(ownerDetails.body.data.id, first.body.data.id);

  const otherUserDetails = await request(app)
    .get(`/api/events/${first.body.data.id}`)
    .set('Authorization', `Bearer ${otherUser.token}`);
  assert.equal(otherUserDetails.status, 404);
  assert.equal(otherUserDetails.body.error.code, 'EVENT_NOT_FOUND');

  const otherUserEvents = await request(app)
    .get('/api/events')
    .set('Authorization', `Bearer ${otherUser.token}`);
  assert.equal(otherUserEvents.status, 200);
  assert.equal(otherUserEvents.body.meta.total, 0);

  const invalidPagination = await request(app)
    .get('/api/events?page=0')
    .set('Authorization', `Bearer ${owner.token}`);
  assert.equal(invalidPagination.status, 400);
});

test('event routes require authentication and reject malformed event IDs', async () => {
  const unauthenticated = await request(app).get('/api/events');
  assert.equal(unauthenticated.status, 401);
  assert.equal(unauthenticated.body.error.code, 'AUTH_REQUIRED');

  const user = await registerAndLogin('ID user', 'event-id@example.com');
  const malformedId = await request(app)
    .get('/api/events/not-an-id')
    .set('Authorization', `Bearer ${user.token}`);
  assert.equal(malformedId.status, 400);
  assert.equal(malformedId.body.error.code, 'INVALID_EVENT_ID');
});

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

  return {
    id: registration.body.data.user.id,
    token: login.body.data.token
  };
}

function createEndpoint(token, name) {
  return request(app)
    .post('/api/webhooks')
    .set('Authorization', `Bearer ${token}`)
    .send({ name, url: 'https://example.com/hooks' });
}

function createEvent(token, endpointId, eventType, payload) {
  return request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${token}`)
    .send({ endpointId, eventType, payload });
}
