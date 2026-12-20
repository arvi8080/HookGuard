const mongoose = require('mongoose');
const {
  registerWebhookEvent,
  listWebhookEvents: listOwnedWebhookEvents,
  getWebhookEvent: getOwnedWebhookEvent
} = require('../services/webhookEventService');
const {
  validateWebhookEvent,
  validateWebhookEventListQuery
} = require('../validation/webhookEvent');

async function createWebhookEvent(req, res, next) {
  const validation = validateWebhookEvent(req.body);
  if (!validation.valid) {
    return sendValidationError(res, validation.errors);
  }

  try {
    const event = await registerWebhookEvent(validation.value, req.user.id);
    return res.status(201).json({ data: toPublicEvent(event) });
  } catch (error) {
    return next(error);
  }
}

async function listWebhookEvents(req, res, next) {
  const validation = validateWebhookEventListQuery(req.query);
  if (!validation.valid) {
    return sendValidationError(res, validation.errors);
  }

  try {
    const result = await listOwnedWebhookEvents(req.user.id, validation.value);
    return res.status(200).json({
      data: result.events.map(toPublicEvent),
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

async function getWebhookEvent(req, res, next) {
  if (!mongoose.isObjectIdOrHexString(req.params.eventId)) {
    return res.status(400).json({
      error: {
        code: 'INVALID_EVENT_ID',
        message: 'Event ID must be a valid identifier'
      }
    });
  }

  try {
    const event = await getOwnedWebhookEvent(req.params.eventId, req.user.id);
    return res.status(200).json({ data: toPublicEvent(event) });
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

function toPublicEvent(event) {
  return {
    id: event.id || event._id.toString(),
    endpointId: event.endpointId.toString(),
    eventType: event.eventType,
    payload: event.payload,
    status: event.status,
    createdAt: event.createdAt
  };
}

module.exports = { createWebhookEvent, listWebhookEvents, getWebhookEvent };
