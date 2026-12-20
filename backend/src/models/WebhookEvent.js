const mongoose = require('mongoose');
const webhookEventTypes = require('../constants/webhookEventTypes');

const webhookEventSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    endpointId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'WebhookEndpoint',
      required: true
    },
    eventType: {
      type: String,
      enum: webhookEventTypes,
      required: true
    },
    payload: {
      type: mongoose.Schema.Types.Mixed,
      required: true
    },
    status: {
      type: String,
      enum: ['received', 'pending', 'processing', 'retry_scheduled', 'delivered', 'failed'],
      default: 'received',
      required: true
    },
    deliveryAttemptCount: {
      type: Number,
      default: 0,
      min: 0,
      select: false
    },
    latestDeliveryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'WebhookDelivery',
      select: false
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false
  }
);

webhookEventSchema.index({ userId: 1, createdAt: -1, _id: -1 });

module.exports = mongoose.model('WebhookEvent', webhookEventSchema);
