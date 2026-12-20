const {
  getRetryConfig,
  processPendingDeliveries
} = require('../services/webhookDeliveryService');

function startWebhookDeliveryWorker() {
  const retryConfig = getRetryConfig();
  let polling = false;
  let stopRequested = false;
  let timer;

  async function poll() {
    if (polling || stopRequested) {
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

  timer = setInterval(poll, retryConfig.pollIntervalMs);
  timer.unref();
  poll();

  return async () => {
    stopRequested = true;
    clearInterval(timer);
    while (polling) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  };
}

module.exports = { startWebhookDeliveryWorker };
