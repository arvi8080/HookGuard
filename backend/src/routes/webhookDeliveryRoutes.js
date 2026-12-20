const express = require('express');
const webhookDeliveryHistoryController = require('../controllers/webhookDeliveryHistoryController');
const authenticate = require('../middleware/authenticate');

const router = express.Router();

router.use(authenticate);
router.get('/', webhookDeliveryHistoryController.listWebhookDeliveries);
router.get('/:deliveryId', webhookDeliveryHistoryController.getWebhookDelivery);

module.exports = router;
