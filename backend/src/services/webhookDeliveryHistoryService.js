const mongoose = require('mongoose');
const WebhookDelivery = require('../models/WebhookDelivery');

async function listWebhookDeliveries(userId, { page, limit, status, endpointId }) {
  const filter = { userId };
  if (status) {
    filter.status = status;
  }
  if (endpointId) {
    filter.endpointId = endpointId;
  }

  const [deliveries, total] = await Promise.all([
    WebhookDelivery.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    WebhookDelivery.countDocuments(filter)
  ]);
  return { deliveries, total, page, limit };
}

function getWebhookDelivery(deliveryId, userId) {
  const identifier = mongoose.isObjectIdOrHexString(deliveryId)
    ? { _id: deliveryId }
    : { deliveryId };
  return WebhookDelivery.findOne({ ...identifier, userId });
}

module.exports = { listWebhookDeliveries, getWebhookDelivery };
