const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

delete process.env.CORS_ORIGIN;
process.env.JWT_SECRET = 'phase-eight-default-cors-test-secret-at-least-32';
process.env.JWT_EXPIRES_IN = '1h';

const app = require('../src/app');

test('cross-origin requests are blocked when CORS_ORIGIN is empty', async () => {
  const response = await request(app)
    .get('/api/deliveries')
    .set('Origin', 'https://not-allowed.example');

  assert.equal(response.status, 401);
  assert.equal(
    'access-control-allow-origin' in response.headers,
    false
  );
});

test('same-origin-style requests with no Origin header remain accepted', async () => {
  const response = await request(app).get('/api/deliveries');

  assert.equal(response.status, 401);
  assert.equal(
    'access-control-allow-origin' in response.headers,
    false
  );
});
