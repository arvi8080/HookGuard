const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const { getJwtExpiresIn, getJwtSecret } = require('../config/auth');

async function registerUser(userData) {
  const user = new User(userData);

  try {
    await user.save();
  } catch (error) {
    if (error.code === 11000 && (error.keyPattern?.email || error.keyValue?.email)) {
      throw new AppError(409, 'EMAIL_ALREADY_REGISTERED', 'An account with this email already exists');
    }
    throw error;
  }

  return user;
}

async function loginUser({ email, password }) {
  const user = await User.findOne({ email }).select('+password');
  if (!user || !(await bcrypt.compare(password, user.password))) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect');
  }

  const token = jwt.sign(
    { sub: user.id },
    getJwtSecret(),
    {
      algorithm: 'HS256',
      expiresIn: getJwtExpiresIn()
    }
  );

  return { user, token };
}

module.exports = { registerUser, loginUser };
