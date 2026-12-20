const test = require('node:test');
const assert = require('node:assert/strict');
const { validateWebhookEndpoint } = require('../src/validation/webhookEndpoint');

test('accepts and trims a valid endpoint', () => {
  const result = validateWebhookEndpoint({
    name: '  Billing events  ',
    url: '  https://hooks.example.com/events  '
  });

  assert.equal(result.valid, true);
  assert.deepEqual(result.value, {
    name: 'Billing events',
    url: 'https://hooks.example.com/events'
  });
});

test('rejects missing fields, unsupported protocols, and unknown fields', () => {
  const result = validateWebhookEndpoint({
    name: ' ',
    url: 'javascript:alert(1)',
    secret: 'unexpected'
  });

  assert.equal(result.valid, false);
  assert.deepEqual(
    result.errors.map((error) => error.field),
    ['secret', 'name', 'url']
  );
});

test('rejects non-object bodies and URLs containing credentials', () => {
  assert.equal(validateWebhookEndpoint([]).valid, false);

  const result = validateWebhookEndpoint({
    name: 'Partner',
    url: 'https://user:password@example.com/hook'
  });

  assert.equal(result.valid, false);
  assert.equal(result.errors[0].field, 'url');
});
