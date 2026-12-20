const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateRegistration(body) {
  const errors = validateObject(body, ['name', 'email', 'password']);
  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!name) {
    errors.push({ field: 'name', message: 'Name is required' });
  } else if (name.length > 100) {
    errors.push({ field: 'name', message: 'Name must be 100 characters or fewer' });
  }

  validateEmail(email, errors);
  validatePassword(password, errors);

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return { valid: true, value: { name, email, password } };
}

function validateLogin(body) {
  const errors = validateObject(body, ['email', 'password']);
  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  validateEmail(email, errors);
  validatePassword(password, errors);

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return { valid: true, value: { email, password } };
}

function validateObject(body, allowedFields) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return [{ field: 'body', message: 'Request body must be a JSON object' }];
  }

  const allowed = new Set(allowedFields);
  return Object.keys(body)
    .filter((field) => !allowed.has(field))
    .map((field) => ({ field, message: 'Unknown field' }));
}

function validateEmail(email, errors) {
  if (!email) {
    errors.push({ field: 'email', message: 'Email is required' });
  } else if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    errors.push({ field: 'email', message: 'Email must be valid' });
  }
}

function validatePassword(password, errors) {
  if (!password) {
    errors.push({ field: 'password', message: 'Password is required' });
  } else if (password.length < 8) {
    errors.push({ field: 'password', message: 'Password must be at least 8 characters' });
  } else if (Buffer.byteLength(password, 'utf8') > 72) {
    errors.push({ field: 'password', message: 'Password must be 72 bytes or fewer' });
  }
}

module.exports = { validateRegistration, validateLogin };
