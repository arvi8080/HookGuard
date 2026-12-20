const mongoose = require('mongoose');

const webhookEndpointSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 100
    },
    url: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2048,
      validate: {
        validator(value) {
          try {
            const parsedUrl = new URL(value);
            return (
              ['http:', 'https:'].includes(parsedUrl.protocol) &&
              Boolean(parsedUrl.hostname) &&
              !parsedUrl.username &&
              !parsedUrl.password
            );
          } catch {
            return false;
          }
        },
        message: 'URL must be a valid HTTP or HTTPS URL without embedded credentials'
      }
    },
    enabled: {
      type: Boolean,
      default: true,
      required: true
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

webhookEndpointSchema.index({ userId: 1, createdAt: -1, _id: -1 });

module.exports = mongoose.model('WebhookEndpoint', webhookEndpointSchema);
