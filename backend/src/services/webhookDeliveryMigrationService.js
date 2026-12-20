const WebhookDelivery = require('../models/WebhookDelivery');
const { getRetryConfig } = require('./webhookDeliveryService');

async function prepareWebhookDeliveryStorage(retryConfig = getRetryConfig()) {
  await WebhookDelivery.init();
  const indexes = await WebhookDelivery.collection.indexes();
  const legacyUniqueAttemptIndex = indexes.find((index) => {
    const keys = Object.entries(index.key || {});
    return (
      index.unique === true &&
      keys.length === 2 &&
      keys[0][0] === 'eventId' &&
      keys[0][1] === 1 &&
      keys[1][0] === 'attemptNumber' &&
      keys[1][1] === 1
    );
  });

  if (legacyUniqueAttemptIndex) {
    await WebhookDelivery.collection.dropIndex(legacyUniqueAttemptIndex.name);
  }

  const cursor = WebhookDelivery.collection
    .find({ attemptCount: { $exists: false } })
    .project({
      status: 1,
      attemptNumber: 1,
      httpStatusCode: 1,
      responseTimeMs: 1,
      responseBody: 1,
      attemptedAt: 1,
      completedAt: 1,
      error: 1,
      createdAt: 1,
      updatedAt: 1
    });
  let operations = [];

  for await (const legacyDelivery of cursor) {
    const now = new Date();
    const wasAttempted = ['succeeded', 'failed'].includes(legacyDelivery.status);
    const attemptedAt = legacyDelivery.attemptedAt || now;
    const completedAt = legacyDelivery.completedAt || (wasAttempted ? attemptedAt : null);
    const attempt = wasAttempted
      ? [{
          attemptNumber: 1,
          status: legacyDelivery.status,
          httpStatusCode: legacyDelivery.httpStatusCode || null,
          responseTimeMs: legacyDelivery.responseTimeMs || null,
          responseBody: legacyDelivery.responseBody || '',
          attemptedAt,
          completedAt,
          error: legacyDelivery.error
        }]
      : [];

    operations.push({
      updateOne: {
        filter: { _id: legacyDelivery._id, attemptCount: { $exists: false } },
        update: {
          $set: {
            attemptNumber: wasAttempted ? 1 : 0,
            attemptCount: wasAttempted ? 1 : 0,
            maxAttempts: retryConfig.maxAttempts,
            status: legacyDelivery.status === 'processing' ? 'pending' : legacyDelivery.status,
            nextAttemptAt: wasAttempted ? null : now,
            attempts: attempt,
            attemptedAt: wasAttempted ? attemptedAt : null,
            completedAt,
            createdAt: legacyDelivery.createdAt || attemptedAt,
            updatedAt: legacyDelivery.updatedAt || completedAt || now
          }
        }
      }
    });

    if (operations.length === 500) {
      await WebhookDelivery.collection.bulkWrite(operations, { ordered: false });
      operations = [];
    }
  }

  if (operations.length > 0) {
    await WebhookDelivery.collection.bulkWrite(operations, { ordered: false });
  }
}

module.exports = { prepareWebhookDeliveryStorage };
