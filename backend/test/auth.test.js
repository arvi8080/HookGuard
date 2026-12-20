const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../src/app');
const User = require('../src/models/User');
const WebhookEndpoint = require('../src/models/WebhookEndpoint');

process.env.JWT_SECRET = 'test-secret-that-is-at-least-32-bytes-long';
process.env.JWT_EXPIRES_IN = '1h';

const databaseName = `hookguard_test_${process.pid}_${Date.now()}`;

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

test('registration validates input, hashes passwords, and rejects duplicate email', async () => {
  const invalid = await request(app).post('/api/auth/register').send({
    name: '',
    email: 'not-an-email',
    password: 'short'
  });
  assert.equal(invalid.status, 400);
  assert.equal(invalid.body.error.code, 'VALIDATION_ERROR');

  const registration = await request(app).post('/api/auth/register').send({
    name: '  Ada Lovelace  ',
    email: 'ADA@example.com',
    password: 'correct horse battery'
  });
  assert.equal(registration.status, 201);
  assert.equal(registration.body.data.user.name, 'Ada Lovelace');
  assert.equal(registration.body.data.user.email, 'ada@example.com');
  assert.equal('password' in registration.body.data.user, false);

  const storedUser = await User.findOne({ email: 'ada@example.com' }).select('+password');
  assert.ok(storedUser);
  assert.notEqual(storedUser.password, 'correct horse battery');
  assert.equal(await bcrypt.compare('correct horse battery', storedUser.password), true);

  const duplicate = await request(app).post('/api/auth/register').send({
    name: 'Another Ada',
    email: 'ada@example.com',
    password: 'another strong password'
  });
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.error.code, 'EMAIL_ALREADY_REGISTERED');
});

test('login returns a signed token and rejects invalid credentials', async () => {
  await request(app).post('/api/auth/register').send({
    name: 'Grace Hopper',
    email: 'grace@example.com',
    password: 'a different strong password'
  }).expect(201);

  const login = await request(app).post('/api/auth/login').send({
    email: 'GRACE@example.com',
    password: 'a different strong password'
  });
  assert.equal(login.status, 200);
  assert.equal(login.body.data.tokenType, 'Bearer');
  assert.equal(login.body.data.user.email, 'grace@example.com');
  assert.equal('password' in login.body.data.user, false);

  const payload = jwt.verify(login.body.data.token, process.env.JWT_SECRET, {
    algorithms: ['HS256']
  });
  assert.equal(payload.sub, login.body.data.user.id);

  const invalidLogin = await request(app).post('/api/auth/login').send({
    email: 'grace@example.com',
    password: 'incorrect password'
  });
  assert.equal(invalidLogin.status, 401);
  assert.equal(invalidLogin.body.error.code, 'INVALID_CREDENTIALS');
  assert.equal(invalidLogin.body.error.message, 'Email or password is incorrect');
});

test('webhook routes reject missing, invalid, and expired tokens', async () => {
  const registration = await request(app).post('/api/auth/register').send({
    name: 'Token User',
    email: 'token@example.com',
    password: 'a sufficiently long password'
  });
  assert.equal(registration.status, 201);

  const userId = registration.body.data.user.id;
  const expiredToken = jwt.sign(
    { sub: userId, exp: Math.floor(Date.now() / 1000) - 1 },
    process.env.JWT_SECRET,
    { algorithm: 'HS256' }
  );

  const missing = await request(app).post('/api/webhooks').send({
    name: 'Example',
    url: 'https://example.com/hook'
  });
  assert.equal(missing.status, 401);
  assert.equal(missing.body.error.code, 'AUTH_REQUIRED');

  const invalid = await request(app)
    .post('/api/webhooks')
    .set('Authorization', 'Bearer invalid-token')
    .send({ name: 'Example', url: 'https://example.com/hook' });
  assert.equal(invalid.status, 401);
  assert.equal(invalid.body.error.code, 'INVALID_TOKEN');

  const expired = await request(app)
    .post('/api/webhooks')
    .set('Authorization', `Bearer ${expiredToken}`)
    .send({ name: 'Example', url: 'https://example.com/hook' });
  assert.equal(expired.status, 401);
  assert.equal(expired.body.error.code, 'TOKEN_EXPIRED');
});

test('webhook endpoint ownership comes from the authenticated user', async () => {
  const ownerRegistration = await request(app).post('/api/auth/register').send({
    name: 'Endpoint Owner',
    email: 'owner@example.com',
    password: 'owner password is strong'
  });
  const otherRegistration = await request(app).post('/api/auth/register').send({
    name: 'Other User',
    email: 'other@example.com',
    password: 'other password is strong'
  });
  assert.equal(ownerRegistration.status, 201);
  assert.equal(otherRegistration.status, 201);

  const ownerLogin = await request(app).post('/api/auth/login').send({
    email: 'owner@example.com',
    password: 'owner password is strong'
  });
  const ownerId = ownerRegistration.body.data.user.id;

  const created = await request(app)
    .post('/api/webhooks')
    .set('Authorization', `Bearer ${ownerLogin.body.data.token}`)
    .send({ name: 'Owner endpoint', url: 'https://example.com/owner-hook' });
  assert.equal(created.status, 201);

  const storedEndpoint = await WebhookEndpoint.findById(created.body.data.id);
  assert.ok(storedEndpoint);
  assert.equal(storedEndpoint.userId.toString(), ownerId);

  const spoofedOwner = await request(app)
    .post('/api/webhooks')
    .set('Authorization', `Bearer ${ownerLogin.body.data.token}`)
    .send({
      name: 'Spoofed endpoint',
      url: 'https://example.com/spoofed-hook',
      userId: otherRegistration.body.data.user.id
    });
  assert.equal(spoofedOwner.status, 400);
  assert.equal(spoofedOwner.body.error.code, 'VALIDATION_ERROR');
});
