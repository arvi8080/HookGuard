const mongoose = require('mongoose');
const {
  registerWebhookEndpoint,
  listWebhookEndpoints: listOwnedWebhookEndpoints,
  getWebhookEndpoint: getOwnedWebhookEndpoint,
  updateWebhookEndpoint: updateOwnedWebhookEndpoint,
  deleteWebhookEndpoint: deleteOwnedWebhookEndpoint
} = require('../services/webhookService');
const {
  validateWebhookEndpoint,
  validateWebhookEndpointUpdate,
  validateEndpointListQuery
} = require('../validation/webhookEndpoint');

async function createWebhookEndpoint(req, res, next) {
  const validation = validateWebhookEndpoint(req.body);
  if (!validation.valid) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: validation.errors
      }
    });
  }

  try {
    const endpoint = await registerWebhookEndpoint(validation.value, req.user.id);
    return res.status(201).json({ data: toPublicEndpoint(endpoint) });
  } catch (error) {
    return handleEndpointError(error, res, next);
  }
}

async function listWebhookEndpoints(req, res, next) {
  const validation = validateEndpointListQuery(req.query);
  if (!validation.valid) {
    return sendValidationError(res, validation.errors);
  }

  try {
    const result = await listOwnedWebhookEndpoints(req.user.id, validation.value);
    return res.status(200).json({
      data: result.endpoints.map(toPublicEndpoint),
      meta: {
        page: result.page,
        limit: result.limit,
        total: result.total,
        pages: Math.ceil(result.total / result.limit)
      }
    });
  } catch (error) {
    return next(error);
  }
}

async function getWebhookEndpoint(req, res, next) {
  if (!isValidEndpointId(req.params.endpointId)) {
    return sendInvalidEndpointId(res);
  }

  try {
    const endpoint = await getOwnedWebhookEndpoint(req.params.endpointId, req.user.id);
    return res.status(200).json({ data: toPublicEndpoint(endpoint) });
  } catch (error) {
    return next(error);
  }
}

async function updateWebhookEndpoint(req, res, next) {
  if (!isValidEndpointId(req.params.endpointId)) {
    return sendInvalidEndpointId(res);
  }

  const validation = validateWebhookEndpointUpdate(req.body);
  if (!validation.valid) {
    return sendValidationError(res, validation.errors);
  }

  try {
    const endpoint = await updateOwnedWebhookEndpoint(
      req.params.endpointId,
      req.user.id,
      validation.value
    );
    return res.status(200).json({ data: toPublicEndpoint(endpoint) });
  } catch (error) {
    return handleEndpointError(error, res, next);
  }
}

async function deleteWebhookEndpoint(req, res, next) {
  if (!isValidEndpointId(req.params.endpointId)) {
    return sendInvalidEndpointId(res);
  }

  try {
    await deleteOwnedWebhookEndpoint(req.params.endpointId, req.user.id);
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
}

function isValidEndpointId(endpointId) {
  return mongoose.isObjectIdOrHexString(endpointId);
}

function sendInvalidEndpointId(res) {
  return res.status(400).json({
    error: {
      code: 'INVALID_ENDPOINT_ID',
      message: 'Endpoint ID must be a valid identifier'
    }
  });
}

function sendValidationError(res, errors) {
  return res.status(400).json({
    error: {
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed',
      details: errors
    }
  });
}

function handleEndpointError(error, res, next) {
  if (error.name === 'ValidationError') {
    return sendValidationError(
      res,
      Object.values(error.errors).map((item) => ({
        field: item.path,
        message: item.message
      }))
    );
  }

  return next(error);
}

function toPublicEndpoint(endpoint) {
  return {
    id: endpoint.id || endpoint._id.toString(),
    name: endpoint.name,
    url: endpoint.url,
    enabled: endpoint.enabled,
    createdAt: endpoint.createdAt,
    updatedAt: endpoint.updatedAt
  };
}

module.exports = {
  createWebhookEndpoint,
  listWebhookEndpoints,
  getWebhookEndpoint,
  updateWebhookEndpoint,
  deleteWebhookEndpoint
};
