export function validateEndpointForm({ name, url }) {
  const errors = {};
  const trimmedName = name.trim();
  const trimmedUrl = url.trim();

  if (!trimmedName) errors.name = 'Give this endpoint a name.';
  else if (trimmedName.length > 100) errors.name = 'Name must be 100 characters or fewer.';

  try {
    const parsed = new URL(trimmedUrl);
    if (
      !['http:', 'https:'].includes(parsed.protocol) ||
      !parsed.hostname ||
      parsed.username ||
      parsed.password
    ) {
      errors.url = 'Use a valid HTTP or HTTPS URL without embedded credentials.';
    }
  } catch {
    errors.url = 'Enter a valid HTTP or HTTPS URL.';
  }

  return errors;
}

export function parseEventPayload(value) {
  try {
    const payload = JSON.parse(value);
    if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
      return { valid: false, error: 'Payload must be a JSON object.' };
    }
    return { valid: true, payload };
  } catch {
    return { valid: false, error: 'Enter valid JSON before creating this event.' };
  }
}
