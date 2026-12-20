const express = require('express');
const webhookEventController = require('../controllers/webhookEventController');
const webhookDeliveryController = require('../controllers/webhookDeliveryController');
const authenticate = require('../middleware/authenticate');

const router = express.Router();

router.use(authenticate);
router.post('/', webhookEventController.createWebhookEvent);
router.post('/:eventId/deliver', webhookDeliveryController.deliverWebhookEvent);
router.get('/', webhookEventController.listWebhookEvents);
router.get('/:eventId', webhookEventController.getWebhookEvent);

module.exports = router;
