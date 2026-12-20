const {
  getRetryConfig,
  processPendingDeliveries
} = require('../services/webhookDeliveryService');

function startWebhookDeliveryWorker() {
  const retryConfig = getRetryConfig();
  let polling = false;

  async function poll() {
    if (polling) {
      return;
    }

    polling = true;
    try {
      await processPendingDeliveries({ retryConfig });
    } catch (error) {
      console.error('Webhook delivery worker poll failed', { name: error.name });
    } finally {
      polling = false;
    }
  }

  const timer = setInterval(poll, retryConfig.pollIntervalMs);
  timer.unref();
  poll();

  return () => clearInterval(timer);
}

module.exports = { startWebhookDeliveryWorker };
