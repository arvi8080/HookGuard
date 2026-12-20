function notFoundHandler(req, res, next) {
  const error = new Error('Route not found');
  error.status = 404;
  error.code = 'NOT_FOUND';
  next(error);
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
    return res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Request body must contain valid JSON'
      }
    });
  }

  if (error.type === 'entity.too.large') {
    return res.status(413).json({
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request body must be 16kb or smaller'
      }
    });
  }

  const status = Number.isInteger(error.status) ? error.status : 500;
  const message = status >= 500 ? 'An unexpected error occurred' : error.message;

  if (status >= 500) {
    console.error('Request failed', { name: error.name, status });
  }

  return res.status(status).json({
    error: {
      code: status >= 500 ? 'INTERNAL_ERROR' : error.code || 'REQUEST_ERROR',
      message
    }
  });
}

module.exports = { notFoundHandler, errorHandler };
