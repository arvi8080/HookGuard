const WebhookEndpoint = require('../models/WebhookEndpoint');
const WebhookEvent = require('../models/WebhookEvent');
const AppError = require('../utils/AppError');

async function registerWebhookEvent(eventData, userId) {
  const endpoint = await WebhookEndpoint.findOne({
    _id: eventData.endpointId,
    userId,
    enabled: true
  }).select('_id');

  if (!endpoint) {
    throw new AppError(404, 'ENDPOINT_NOT_FOUND', 'Enabled webhook endpoint not found');
  }

  return WebhookEvent.create({
    ...eventData,
    endpointId: endpoint._id,
    userId,
    status: 'received'
  });
}

async function listWebhookEvents(userId, { page, limit }) {
  const filter = { userId };
  const [events, total] = await Promise.all([
    WebhookEvent.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    WebhookEvent.countDocuments(filter)
  ]);

  return { events, total, page, limit };
}

async function getWebhookEvent(eventId, userId) {
  const event = await WebhookEvent.findOne({ _id: eventId, userId });
  if (!event) {
    throw new AppError(404, 'EVENT_NOT_FOUND', 'Webhook event not found');
  }

  return event;
}

module.exports = { registerWebhookEvent, listWebhookEvents, getWebhookEvent };
