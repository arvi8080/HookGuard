const { loginUser, registerUser } = require('../services/authService');
const { validateLogin, validateRegistration } = require('../validation/auth');

async function register(req, res, next) {
  const validation = validateRegistration(req.body);
  if (!validation.valid) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: validation.errors
      }
    });
  }

  try {
    const user = await registerUser(validation.value);
    return res.status(201).json({ data: { user: toPublicUser(user) } });
  } catch (error) {
    return next(error);
  }
}

async function login(req, res, next) {
  const validation = validateLogin(req.body);
  if (!validation.valid) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: validation.errors
      }
    });
  }

  try {
    const { user, token } = await loginUser(validation.value);
    return res.status(200).json({
      data: {
        user: toPublicUser(user),
        token,
        tokenType: 'Bearer'
      }
    });
  } catch (error) {
    return next(error);
  }
}

function toPublicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt
  };
}

module.exports = { register, login };
