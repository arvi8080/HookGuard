const {
  listWebhookDeliveries: listOwnedWebhookDeliveries,
  getWebhookDelivery: getOwnedWebhookDelivery
} = require('../services/webhookDeliveryHistoryService');
const {
  validateDeliveryListQuery,
  isValidDeliveryId
} = require('../validation/deliveryHistory');

async function listWebhookDeliveries(req, res, next) {
  const validation = validateDeliveryListQuery(req.query);
  if (!validation.valid) {
    return sendValidationError(res, validation.errors);
  }

  try {
    const result = await listOwnedWebhookDeliveries(req.user.id, validation.value);
    return res.status(200).json({
      data: result.deliveries.map(toPublicDelivery),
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

async function getWebhookDelivery(req, res, next) {
  if (!isValidDeliveryId(req.params.deliveryId)) {
    return res.status(400).json({
      error: {
        code: 'INVALID_DELIVERY_ID',
        message: 'Delivery ID must be a valid identifier'
      }
    });
  }

  try {
    const delivery = await getOwnedWebhookDelivery(req.params.deliveryId, req.user.id);
    if (!delivery) {
      return res.status(404).json({
        error: {
          code: 'DELIVERY_NOT_FOUND',
          message: 'Webhook delivery not found'
        }
      });
    }
    return res.status(200).json({ data: toPublicDelivery(delivery) });
  } catch (error) {
    return next(error);
  }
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

function toPublicDelivery(delivery) {
  const attempts = delivery.attempts?.length
    ? delivery.attempts
    : delivery.attemptNumber
      ? [{
          attemptNumber: delivery.attemptNumber,
          status: delivery.status,
          httpStatusCode: delivery.httpStatusCode,
          responseTimeMs: delivery.responseTimeMs,
          attemptedAt: delivery.attemptedAt,
          completedAt: delivery.completedAt,
          error: delivery.error
        }]
      : [];
  return {
    id: delivery.id || delivery._id.toString(),
    deliveryId: delivery.deliveryId,
    endpointId: delivery.endpointId.toString(),
    eventId: delivery.eventId.toString(),
    attemptNumber: delivery.attemptNumber,
    attemptCount: delivery.attemptCount ?? delivery.attemptNumber,
    maxAttempts: delivery.maxAttempts,
    status: delivery.status,
    nextAttemptAt: delivery.nextAttemptAt,
    httpStatusCode: delivery.httpStatusCode,
    responseTimeMs: delivery.responseTimeMs,
    attemptedAt: delivery.attemptedAt,
    completedAt: delivery.completedAt,
    error: sanitizeError(delivery.error),
    attempts: attempts.map((attempt) => ({
      attemptNumber: attempt.attemptNumber,
      status: attempt.status,
      httpStatusCode: attempt.httpStatusCode,
      responseTimeMs: attempt.responseTimeMs,
      attemptedAt: attempt.attemptedAt,
      completedAt: attempt.completedAt,
      error: sanitizeError(attempt.error)
    })),
    createdAt: delivery.createdAt
  };
}

function sanitizeError(error) {
  return error?.code
    ? { code: error.code, message: error.message }
    : null;
}

module.exports = { listWebhookDeliveries, getWebhookDelivery };
