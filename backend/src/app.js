const express = require('express');
const authRoutes = require('./routes/authRoutes');
const webhookRoutes = require('./routes/webhookRoutes');
const webhookEventRoutes = require('./routes/webhookEventRoutes');
const webhookDeliveryRoutes = require('./routes/webhookDeliveryRoutes');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const app = express();

app.use(express.json({ limit: '16kb' }));
app.use('/api/auth', authRoutes);
app.use('/api/webhooks', webhookRoutes);
app.use('/api/events', webhookEventRoutes);
app.use('/api/deliveries', webhookDeliveryRoutes);
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
