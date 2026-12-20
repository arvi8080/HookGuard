const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

process.env.CORS_ORIGIN = 'https://allowed.example';
process.env.JWT_SECRET = 'phase-eight-security-test-secret-at-least-32-bytes';
process.env.JWT_EXPIRES_IN = '1h';

const app = require('../src/app');

test('API adds security headers and rejects disallowed CORS origins', async () => {
  const response = await request(app)
    .get('/api/deliveries')
    .set('Origin', 'https://blocked.example');

  assert.equal(response.status, 401);
  assert.equal(response.headers['x-content-type-options'], 'nosniff');
  assert.equal('access-control-allow-origin' in response.headers, false);
  assert.ok(response.headers.ratelimit || response.headers['ratelimit-policy']);
});

test('API permits explicitly configured CORS origins', async () => {
  const response = await request(app)
    .get('/api/deliveries')
    .set('Origin', 'https://allowed.example');

  assert.equal(response.status, 401);
  assert.equal(
    response.headers['access-control-allow-origin'],
    'https://allowed.example'
  );
});

test('authentication rate limit returns 429 after configured request volume', async () => {
  let lastResponse;
  for (let index = 0; index < 101; index += 1) {
    lastResponse = await request(app)
      .post('/api/auth/login')
      .send({});
  }

  assert.equal(lastResponse.status, 429);
  assert.equal(lastResponse.body.error.code, 'RATE_LIMIT_EXCEEDED');
});
