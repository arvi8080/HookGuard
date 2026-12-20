import { apiClient } from './apiClient';

export async function login(credentials) {
  const response = await apiClient.post('/auth/login', credentials);
  return response.data.data;
}

export async function register(details) {
  const response = await apiClient.post('/auth/register', details);
  return response.data.data;
}
