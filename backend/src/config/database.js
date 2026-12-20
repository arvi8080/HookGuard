const mongoose = require('mongoose');

async function connectDatabase(uri = process.env.MONGO_URI) {
  if (!uri) {
    const error = new Error('MONGO_URI must be set');
    error.code = 'MONGO_URI_CONFIGURATION';
    throw error;
  }

  return mongoose.connect(uri);
}

module.exports = connectDatabase;
