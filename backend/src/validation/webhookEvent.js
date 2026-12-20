const mongoose = require('mongoose');
const webhookEventTypes = require('../constants/webhookEventTypes');

const allowedCreateFields = new Set(['endpointId', 'eventType', 'payload']);

function validateWebhookEvent(body) {
  const errors = validateObjectFields(body, allowedCreateFields);
  if (!isJsonObject(body)) {
    return { valid: false, errors };
  }

  const endpointId = typeof body.endpointId === 'string' ? body.endpointId.trim() : '';
  if (!endpointId) {
    errors.push({ field: 'endpointId', message: 'Endpoint ID is required' });
  } else if (!mongoose.isObjectIdOrHexString(endpointId)) {
    errors.push({ field: 'endpointId', message: 'Endpoint ID must be a valid identifier' });
  }

  if (typeof body.eventType !== 'string' || !webhookEventTypes.includes(body.eventType)) {
    errors.push({
      field: 'eventType',
      message: `Event type must be one of: ${webhookEventTypes.join(', ')}`
    });
  }

  if (!isJsonObject(body.payload)) {
    errors.push({ field: 'payload', message: 'Payload must be a JSON object' });
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    value: { endpointId, eventType: body.eventType, payload: body.payload }
  };
}

function validateWebhookEventListQuery(query) {
  const errors = [];
  const allowedFields = new Set(['page', 'limit']);

  for (const field of Object.keys(query)) {
    if (!allowedFields.has(field)) {
      errors.push({ field, message: 'Unknown query parameter' });
    }
  }

  const page = parsePositiveInteger(query.page, 'page', 1, errors);
  const limit = parsePositiveInteger(query.limit, 'limit', 20, errors);
  if (limit > 100) {
    errors.push({ field: 'limit', message: 'Limit must be 100 or fewer' });
  }
  if (!Number.isSafeInteger((page - 1) * limit)) {
    errors.push({ field: 'page', message: 'Page and limit produce an unsafe offset' });
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return { valid: true, value: { page, limit } };
}

function validateObjectFields(body, allowed) {
  if (!isJsonObject(body)) {
    return [{ field: 'body', message: 'Request body must be a JSON object' }];
  }

  return Object.keys(body)
    .filter((field) => !allowed.has(field))
    .map((field) => ({ field, message: 'Unknown field' }));
}

function isJsonObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function parsePositiveInteger(value, field, fallback, errors) {
  if (value === undefined) {
    return fallback;
  }

  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    errors.push({ field, message: `${field} must be a positive integer` });
    return fallback;
  }

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) {
    errors.push({ field, message: `${field} must be a safe integer` });
    return fallback;
  }

  return parsed;
}

module.exports = { validateWebhookEvent, validateWebhookEventListQuery };
