const allowedFields = new Set(['name', 'url']);
const updateFields = new Set(['name', 'url', 'enabled']);

function validateWebhookEndpoint(body) {
  const errors = validateObjectFields(body, allowedFields);
  if (!isJsonObject(body)) {
    return { valid: false, errors };
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name) {
    errors.push({ field: 'name', message: 'Name is required' });
  } else if (name.length > 100) {
    errors.push({ field: 'name', message: 'Name must be 100 characters or fewer' });
  }

  const url = typeof body.url === 'string' ? body.url.trim() : '';
  if (!url) {
    errors.push({ field: 'url', message: 'URL is required' });
  } else if (url.length > 2048 || !isAllowedUrl(url)) {
    errors.push({
      field: 'url',
      message: 'URL must be a valid HTTP or HTTPS URL without embedded credentials'
    });
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return { valid: true, value: { name, url } };
}

function validateWebhookEndpointUpdate(body) {
  const errors = validateObjectFields(body, updateFields);
  if (!isJsonObject(body)) {
    return { valid: false, errors };
  }

  const value = {};
  const fields = Object.keys(body).filter((field) => updateFields.has(field));
  if (fields.length === 0) {
    errors.push({ field: 'body', message: 'Provide at least one field to update' });
  }

  if (Object.prototype.hasOwnProperty.call(body, 'name')) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) {
      errors.push({ field: 'name', message: 'Name is required' });
    } else if (name.length > 100) {
      errors.push({ field: 'name', message: 'Name must be 100 characters or fewer' });
    } else {
      value.name = name;
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, 'url')) {
    const url = typeof body.url === 'string' ? body.url.trim() : '';
    if (!url) {
      errors.push({ field: 'url', message: 'URL is required' });
    } else if (url.length > 2048 || !isAllowedUrl(url)) {
      errors.push({
        field: 'url',
        message: 'URL must be a valid HTTP or HTTPS URL without embedded credentials'
      });
    } else {
      value.url = url;
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, 'enabled')) {
    if (typeof body.enabled !== 'boolean') {
      errors.push({ field: 'enabled', message: 'Enabled must be a boolean' });
    } else {
      value.enabled = body.enabled;
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return { valid: true, value };
}

function validateEndpointListQuery(query) {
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

function isAllowedUrl(value) {
  try {
    const parsedUrl = new URL(value);
    return (
      ['http:', 'https:'].includes(parsedUrl.protocol) &&
      Boolean(parsedUrl.hostname) &&
      !parsedUrl.username &&
      !parsedUrl.password
    );
  } catch {
    return false;
  }
}

module.exports = {
  validateWebhookEndpoint,
  validateWebhookEndpointUpdate,
  validateEndpointListQuery
};
