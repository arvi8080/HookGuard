const WebhookEndpoint = require('../models/WebhookEndpoint');
const AppError = require('../utils/AppError');

function registerWebhookEndpoint(endpointData, userId) {
  return WebhookEndpoint.create({ ...endpointData, userId });
}

async function listWebhookEndpoints(userId, { page, limit }) {
  const filter = { userId };
  const [endpoints, total] = await Promise.all([
    WebhookEndpoint.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    WebhookEndpoint.countDocuments(filter)
  ]);

  return { endpoints, total, page, limit };
}

async function getWebhookEndpoint(endpointId, userId) {
  const endpoint = await WebhookEndpoint.findOne({ _id: endpointId, userId });
  if (!endpoint) {
    throw new AppError(404, 'ENDPOINT_NOT_FOUND', 'Webhook endpoint not found');
  }

  return endpoint;
}

async function updateWebhookEndpoint(endpointId, userId, changes) {
  const endpoint = await WebhookEndpoint.findOneAndUpdate(
    { _id: endpointId, userId },
    { $set: changes },
    { returnDocument: 'after', runValidators: true }
  );
  if (!endpoint) {
    throw new AppError(404, 'ENDPOINT_NOT_FOUND', 'Webhook endpoint not found');
  }

  return endpoint;
}

async function deleteWebhookEndpoint(endpointId, userId) {
  const endpoint = await WebhookEndpoint.findOneAndDelete({ _id: endpointId, userId });
  if (!endpoint) {
    throw new AppError(404, 'ENDPOINT_NOT_FOUND', 'Webhook endpoint not found');
  }
}

module.exports = {
  registerWebhookEndpoint,
  listWebhookEndpoints,
  getWebhookEndpoint,
  updateWebhookEndpoint,
  deleteWebhookEndpoint
};
