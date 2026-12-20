import { apiClient } from './apiClient';

export async function listEvents(params = {}) {
  const response = await apiClient.get('/events', { params });
  return response.data;
}

export async function getEvent(eventId) {
  const response = await apiClient.get(`/events/${eventId}`);
  return response.data.data;
}

export async function createEvent(event) {
  const response = await apiClient.post('/events', event);
  return response.data.data;
}

export async function deliverEvent(eventId) {
  const response = await apiClient.post(`/events/${eventId}/deliver`);
  return response.data.data;
}
