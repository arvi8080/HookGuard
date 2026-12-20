const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const request = require('supertest');

process.env.JWT_SECRET = 'phase-three-test-secret-at-least-32-bytes';
process.env.JWT_EXPIRES_IN = '1h';

const app = require('../src/app');
const User = require('../src/models/User');
const WebhookEndpoint = require('../src/models/WebhookEndpoint');
const databaseName = `hookguard_crud_test_${process.pid}_${Date.now()}`;

test.before(async () => {
  await mongoose.connect('mongodb://127.0.0.1:27017', { dbName: databaseName });
  await Promise.all([User.init(), WebhookEndpoint.init()]);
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

test('endpoint CRUD is paginated, validated, and restricted to the owning user', async () => {
  const owner = await registerAndLogin('Owner', 'crud-owner@example.com');
  const otherUser = await registerAndLogin('Other user', 'crud-other@example.com');

  const first = await createEndpoint(owner.token, 'First endpoint');
  const second = await createEndpoint(owner.token, 'Second endpoint');
  const third = await createEndpoint(owner.token, 'Third endpoint');
  const otherEndpoint = await createEndpoint(otherUser.token, 'Other user endpoint');

  assert.equal(first.body.data.enabled, true);

  const firstPage = await request(app)
    .get('/api/webhooks?page=1&limit=2')
    .set('Authorization', `Bearer ${owner.token}`);
  assert.equal(firstPage.status, 200);
  assert.equal(firstPage.body.data.length, 2);
  assert.deepEqual(firstPage.body.meta, { page: 1, limit: 2, total: 3, pages: 2 });
  assert.equal(firstPage.body.data.some((item) => item.id === otherEndpoint.body.data.id), false);
  assert.equal('userId' in firstPage.body.data[0], false);

  const secondPage = await request(app)
    .get('/api/webhooks?page=2&limit=2')
    .set('Authorization', `Bearer ${owner.token}`);
  assert.equal(secondPage.status, 200);
  assert.equal(secondPage.body.data.length, 1);
  assert.equal(secondPage.body.data[0].id, first.body.data.id);

  const details = await request(app)
    .get(`/api/webhooks/${second.body.data.id}`)
    .set('Authorization', `Bearer ${owner.token}`);
  assert.equal(details.status, 200);
  assert.equal(details.body.data.name, 'Second endpoint');

  const hiddenDetails = await request(app)
    .get(`/api/webhooks/${second.body.data.id}`)
    .set('Authorization', `Bearer ${otherUser.token}`);
  assert.equal(hiddenDetails.status, 404);

  const invalidId = await request(app)
    .get('/api/webhooks/not-an-object-id')
    .set('Authorization', `Bearer ${owner.token}`);
  assert.equal(invalidId.status, 400);
  assert.equal(invalidId.body.error.code, 'INVALID_ENDPOINT_ID');

  const updated = await request(app)
    .patch(`/api/webhooks/${second.body.data.id}`)
    .set('Authorization', `Bearer ${owner.token}`)
    .send({
      name: 'Updated endpoint',
      url: 'https://example.com/updated-hook',
      enabled: false
    });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.data.name, 'Updated endpoint');
  assert.equal(updated.body.data.url, 'https://example.com/updated-hook');
  assert.equal(updated.body.data.enabled, false);

  const reenabled = await request(app)
    .patch(`/api/webhooks/${second.body.data.id}`)
    .set('Authorization', `Bearer ${owner.token}`)
    .send({ enabled: true });
  assert.equal(reenabled.status, 200);
  assert.equal(reenabled.body.data.enabled, true);

  const invalidUpdate = await request(app)
    .patch(`/api/webhooks/${second.body.data.id}`)
    .set('Authorization', `Bearer ${owner.token}`)
    .send({ enabled: 'false' });
  assert.equal(invalidUpdate.status, 400);
  assert.equal(invalidUpdate.body.error.code, 'VALIDATION_ERROR');

  const otherUserUpdate = await request(app)
    .patch(`/api/webhooks/${second.body.data.id}`)
    .set('Authorization', `Bearer ${otherUser.token}`)
    .send({ enabled: true });
  assert.equal(otherUserUpdate.status, 404);

  const otherUserDelete = await request(app)
    .delete(`/api/webhooks/${third.body.data.id}`)
    .set('Authorization', `Bearer ${otherUser.token}`);
  assert.equal(otherUserDelete.status, 404);
  assert.ok(await WebhookEndpoint.findById(third.body.data.id));

  const deleted = await request(app)
    .delete(`/api/webhooks/${second.body.data.id}`)
    .set('Authorization', `Bearer ${owner.token}`);
  assert.equal(deleted.status, 204);

  const deletedDetails = await request(app)
    .get(`/api/webhooks/${second.body.data.id}`)
    .set('Authorization', `Bearer ${owner.token}`);
  assert.equal(deletedDetails.status, 404);

  const invalidPagination = await request(app)
    .get('/api/webhooks?page=0')
    .set('Authorization', `Bearer ${owner.token}`);
  assert.equal(invalidPagination.status, 400);

  const unsafeOffset = await request(app)
    .get('/api/webhooks?page=9007199254740991&limit=100')
    .set('Authorization', `Bearer ${owner.token}`);
  assert.equal(unsafeOffset.status, 400);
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
