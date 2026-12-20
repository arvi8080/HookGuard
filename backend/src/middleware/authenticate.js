const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const { getJwtSecret } = require('../config/auth');

async function authenticate(req, res, next) {
  const authorization = req.get('authorization');
  if (!authorization) {
    return next(new AppError(401, 'AUTH_REQUIRED', 'Authentication is required'));
  }

  const [scheme, token, extra] = authorization.trim().split(/\s+/);
  if (scheme?.toLowerCase() !== 'bearer' || !token || extra) {
    return next(new AppError(401, 'INVALID_TOKEN', 'Authentication token is invalid'));
  }

  try {
    const payload = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });
    if (
      !payload ||
      typeof payload !== 'object' ||
      typeof payload.sub !== 'string' ||
      !mongoose.isValidObjectId(payload.sub)
    ) {
      return next(new AppError(401, 'INVALID_TOKEN', 'Authentication token is invalid'));
    }

    const userExists = await User.exists({ _id: payload.sub });
    if (!userExists) {
      return next(new AppError(401, 'INVALID_TOKEN', 'Authentication token is invalid'));
    }

    req.user = { id: payload.sub };
    return next();
  } catch (error) {
    if (error instanceof AppError) {
      return next(error);
    }
    if (error.name === 'TokenExpiredError') {
      return next(new AppError(401, 'TOKEN_EXPIRED', 'Authentication token has expired'));
    }
    if (error.name === 'JsonWebTokenError' || error.name === 'NotBeforeError') {
      return next(new AppError(401, 'INVALID_TOKEN', 'Authentication token is invalid'));
    }
    return next(error);
  }
}

module.exports = authenticate;
