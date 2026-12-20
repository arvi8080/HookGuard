import { apiClient } from './apiClient';

export async function listDeliveries(params = {}) {
  const response = await apiClient.get('/deliveries', { params });
  return response.data;
}

export async function getDelivery(deliveryId) {
  const response = await apiClient.get(`/deliveries/${deliveryId}`);
  return response.data.data;
}
