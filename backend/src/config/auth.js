const JWT_EXPIRES_IN_PATTERN = /^[1-9]\d*(s|m|h|d)$/;

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret, 'utf8') < 32) {
    const error = new Error('JWT_SECRET must be at least 32 bytes');
    error.code = 'JWT_SECRET_CONFIGURATION';
    throw error;
  }

  return secret;
}

function getJwtExpiresIn() {
  const expiresIn = process.env.JWT_EXPIRES_IN || '1h';
  if (!JWT_EXPIRES_IN_PATTERN.test(expiresIn)) {
    const error = new Error('JWT_EXPIRES_IN must be a positive duration such as 1h');
    error.code = 'JWT_EXPIRES_IN_CONFIGURATION';
    throw error;
  }

  return expiresIn;
}

function validateAuthConfig() {
  getJwtSecret();
  getJwtExpiresIn();
}

module.exports = { getJwtSecret, getJwtExpiresIn, validateAuthConfig };
