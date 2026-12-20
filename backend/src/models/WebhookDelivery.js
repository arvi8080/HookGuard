const mongoose = require('mongoose');
const webhookDeliveryStatuses = require('../constants/webhookDeliveryStatuses');

const webhookDeliveryAttemptSchema = new mongoose.Schema(
  {
    attemptNumber: { type: Number, required: true, min: 1 },
    status: {
      type: String,
      enum: ['processing', 'succeeded', 'failed', 'retry_scheduled'],
      required: true
    },
    httpStatusCode: { type: Number, min: 100, max: 599, default: null },
    responseTimeMs: { type: Number, min: 0, default: null },
    responseBody: { type: String, maxlength: 2048, default: '' },
    attemptedAt: { type: Date, required: true },
    completedAt: { type: Date, default: null },
    error: {
      code: { type: String, maxlength: 40 },
      message: { type: String, maxlength: 160 },
      _id: false
    }
  },
  { _id: false }
);

const webhookDeliverySchema = new mongoose.Schema(
  {
    deliveryId: {
      type: String,
      required: true,
      unique: true
    },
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
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'WebhookEvent',
      required: true
    },
    attemptNumber: {
      type: Number,
      default: 0,
      min: 0,
      required: true
    },
    attemptCount: {
      type: Number,
      default: 0,
      min: 0,
      required: true
    },
    maxAttempts: {
      type: Number,
      min: 1,
      max: 10,
      required: true
    },
    status: {
      type: String,
      enum: webhookDeliveryStatuses,
      default: 'pending',
      required: true
    },
    nextAttemptAt: {
      type: Date,
      default: Date.now
    },
    leaseToken: {
      type: String,
      select: false
    },
    leaseUntil: {
      type: Date,
      select: false
    },
    attempts: {
      type: [webhookDeliveryAttemptSchema],
      default: []
    },
    httpStatusCode: {
      type: Number,
      min: 100,
      max: 599,
      default: null
    },
    responseTimeMs: {
      type: Number,
      min: 0,
      default: null
    },
    responseBody: {
      type: String,
      maxlength: 2048,
      default: ''
    },
    attemptedAt: {
      type: Date,
      default: null
    },
    completedAt: {
      type: Date,
      default: null
    },
    error: {
      code: { type: String, maxlength: 40 },
      message: { type: String, maxlength: 160 },
      _id: false
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

webhookDeliverySchema.index({ status: 1, nextAttemptAt: 1, createdAt: 1 });
webhookDeliverySchema.index({ status: 1, leaseUntil: 1 });
webhookDeliverySchema.index({ userId: 1, createdAt: -1, _id: -1 });
webhookDeliverySchema.index({ userId: 1, status: 1, createdAt: -1, _id: -1 });
webhookDeliverySchema.index({ userId: 1, endpointId: 1, createdAt: -1, _id: -1 });

module.exports = mongoose.model('WebhookDelivery', webhookDeliverySchema);
