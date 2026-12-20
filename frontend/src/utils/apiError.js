export function getApiErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  const apiMessage = error?.response?.data?.error?.message;
  if (typeof apiMessage === 'string' && apiMessage.length > 0) {
    const details = error?.response?.data?.error?.details;
    if (Array.isArray(details) && details.length > 0) {
      const description = details
        .map((item) => [item.field, item.message].filter(Boolean).join(': '))
        .filter(Boolean)
        .join('; ');
      if (description) return `${apiMessage}: ${description}`;
    }
    return apiMessage;
  }

  if (error?.code === 'ECONNABORTED') {
    return 'The request timed out. Please try again.';
  }
  if (!error?.response) {
    return 'Could not reach the API. Check your connection and try again.';
  }
  return fallback;
}
