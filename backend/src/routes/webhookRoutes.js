const express = require('express');
const webhookController = require('../controllers/webhookController');
const authenticate = require('../middleware/authenticate');

const router = express.Router();

router.use(authenticate);
router.post('/', webhookController.createWebhookEndpoint);
router.get('/', webhookController.listWebhookEndpoints);
router.get('/:endpointId', webhookController.getWebhookEndpoint);
router.patch('/:endpointId', webhookController.updateWebhookEndpoint);
router.delete('/:endpointId', webhookController.deleteWebhookEndpoint);

module.exports = router;
