const mongoose = require('mongoose');
const webhookDeliveryStatuses = require('../constants/webhookDeliveryStatuses');

const DELIVERY_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function validateDeliveryListQuery(query) {
  const errors = [];
  const allowedFields = new Set(['page', 'limit', 'status', 'endpointId']);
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

  let endpointId;
  if (query.endpointId !== undefined) {
    if (
      typeof query.endpointId !== 'string' ||
      !mongoose.isObjectIdOrHexString(query.endpointId)
    ) {
      errors.push({ field: 'endpointId', message: 'Endpoint ID must be a valid identifier' });
    } else {
      endpointId = query.endpointId;
    }
  }

  if (query.status !== undefined) {
    if (
      typeof query.status !== 'string' ||
      !webhookDeliveryStatuses.includes(query.status)
    ) {
      errors.push({
        field: 'status',
        message: `Status must be one of: ${webhookDeliveryStatuses.join(', ')}`
      });
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    value: { page, limit, status: query.status, endpointId }
  };
}

function isValidDeliveryId(deliveryId) {
  return (
    typeof deliveryId === 'string' &&
    (DELIVERY_ID_PATTERN.test(deliveryId) || mongoose.isObjectIdOrHexString(deliveryId))
  );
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

module.exports = { validateDeliveryListQuery, isValidDeliveryId };
