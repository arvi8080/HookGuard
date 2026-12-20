const mongoose = require('mongoose');
const { triggerWebhookDelivery } = require('../services/webhookDeliveryService');

async function deliverWebhookEvent(req, res, next) {
  if (!mongoose.isObjectIdOrHexString(req.params.eventId)) {
    return res.status(400).json({
      error: {
        code: 'INVALID_EVENT_ID',
        message: 'Event ID must be a valid identifier'
      }
    });
  }

  try {
    const delivery = await triggerWebhookDelivery(req.params.eventId, req.user.id);
    return res.status(200).json({ data: toPublicDelivery(delivery) });
  } catch (error) {
    return next(error);
  }
}

function toPublicDelivery(delivery) {
  return {
    id: delivery.id || delivery._id.toString(),
    deliveryId: delivery.deliveryId,
    endpointId: delivery.endpointId.toString(),
    eventId: delivery.eventId.toString(),
    attemptNumber: delivery.attemptNumber,
    attemptCount: delivery.attemptCount,
    maxAttempts: delivery.maxAttempts,
    status: delivery.status,
    nextAttemptAt: delivery.nextAttemptAt,
    httpStatusCode: delivery.httpStatusCode,
    responseTimeMs: delivery.responseTimeMs,
    attemptedAt: delivery.attemptedAt,
    completedAt: delivery.completedAt,
    error: delivery.error?.code
      ? { code: delivery.error.code, message: delivery.error.message }
      : null,
    attempts: (delivery.attempts || []).map((attempt) => ({
      attemptNumber: attempt.attemptNumber,
      status: attempt.status,
      httpStatusCode: attempt.httpStatusCode,
      responseTimeMs: attempt.responseTimeMs,
      attemptedAt: attempt.attemptedAt,
      completedAt: attempt.completedAt,
      error: attempt.error?.code
        ? { code: attempt.error.code, message: attempt.error.message }
        : null
    }))
  };
}

module.exports = { deliverWebhookEvent };
