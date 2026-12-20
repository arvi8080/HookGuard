const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const authRoutes = require('./routes/authRoutes');
const webhookRoutes = require('./routes/webhookRoutes');
const webhookEventRoutes = require('./routes/webhookEventRoutes');
const webhookDeliveryRoutes = require('./routes/webhookDeliveryRoutes');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const app = express();

app.disable('x-powered-by');
app.use(helmet());

const corsOrigins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
app.use(cors({
  origin(origin, callback) {
    if (!origin || (corsOrigins.length > 0 && corsOrigins.includes(origin))) {
      callback(null, true);
      return;
    }
    callback(null, false);
  },
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Authorization', 'Content-Type', 'Accept']
}));

const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler(req, res) {
    return res.status(429).json({
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many requests; please try again later'
      }
    });
  }
});
const apiRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler(req, res) {
    return res.status(429).json({
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many requests; please try again later'
      }
    });
  }
});

app.use(express.json({ limit: '16kb' }));
app.use('/api/auth', authRateLimit, authRoutes);
app.use('/api/webhooks', apiRateLimit, webhookRoutes);
app.use('/api/events', apiRateLimit, webhookEventRoutes);
app.use('/api/deliveries', apiRateLimit, webhookDeliveryRoutes);
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
