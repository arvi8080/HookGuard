require('dotenv').config();

const connectDatabase = require('./config/database');
const { validateAuthConfig } = require('./config/auth');
const { getRetryConfig } = require('./services/webhookDeliveryService');
const {
  prepareWebhookDeliveryStorage
} = require('./services/webhookDeliveryMigrationService');
const { startWebhookDeliveryWorker } = require('./workers/webhookDeliveryWorker');
const app = require('./app');

const port = Number(process.env.PORT) || 3000;

async function startServer() {
  validateAuthConfig();
  getRetryConfig();
  await connectDatabase();
  await prepareWebhookDeliveryStorage();
  startWebhookDeliveryWorker();
  app.listen(port, () => {
    console.log(`HookGuard API listening on port ${port}`);
  });
}

startServer().catch((error) => {
  console.error('Failed to start HookGuard API', {
    name: error.name,
    code: error.code
  });
  process.exitCode = 1;
});
