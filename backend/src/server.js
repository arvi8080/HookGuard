require('dotenv').config();

const connectDatabase = require('./config/database');
const mongoose = require('mongoose');
const { validateAuthConfig } = require('./config/auth');
const { getRetryConfig } = require('./services/webhookDeliveryService');
const {
  prepareWebhookDeliveryStorage
} = require('./services/webhookDeliveryMigrationService');
const { startWebhookDeliveryWorker } = require('./workers/webhookDeliveryWorker');
const app = require('./app');

const port = Number(process.env.PORT) || 3000;
let httpServer;
let stopWorker;
let shuttingDown = false;

async function startServer() {
  validateAuthConfig();
  getRetryConfig();
  await connectDatabase();
  await prepareWebhookDeliveryStorage();
  stopWorker = startWebhookDeliveryWorker();
  httpServer = app.listen(port, () => {
    console.log(`HookGuard API listening on port ${port}`);
  });
  return httpServer;
}

async function shutdown(signal) {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  console.log(`Shutdown requested (${signal})`);

  if (stopWorker) {
    await stopWorker();
  }
  await new Promise((resolve) => {
    if (!httpServer) {
      resolve();
      return;
    }
    httpServer.close(() => resolve());
  });
  await mongoose.disconnect();
}

if (require.main === module) {
  process.once('SIGINT', () => shutdown('SIGINT').catch(() => {}));
  process.once('SIGTERM', () => shutdown('SIGTERM').catch(() => {}));

  startServer().catch((error) => {
    console.error('Failed to start HookGuard API', {
      name: error.name,
      code: error.code
    });
    process.exitCode = 1;
  });
}

module.exports = { startServer, shutdown };
