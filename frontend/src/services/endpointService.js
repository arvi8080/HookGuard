import { apiClient } from './apiClient';

export async function listEndpoints(params = {}) {
  const response = await apiClient.get('/webhooks', { params });
  return response.data;
}

export async function listAllEndpoints() {
  const firstPage = await listEndpoints({ page: 1, limit: 100 });
  const endpoints = [...firstPage.data];
  for (let page = 2; page <= firstPage.meta.pages; page += 1) {
    const result = await listEndpoints({ page, limit: 100 });
    endpoints.push(...result.data);
  }
  return endpoints;
}

export async function getEndpoint(endpointId) {
  const response = await apiClient.get(`/webhooks/${endpointId}`);
  return response.data.data;
}

export async function createEndpoint(endpoint) {
  const response = await apiClient.post('/webhooks', endpoint);
  return response.data.data;
}

export async function updateEndpoint(endpointId, changes) {
  const response = await apiClient.patch(`/webhooks/${endpointId}`, changes);
  return response.data.data;
}

export async function deleteEndpoint(endpointId) {
  await apiClient.delete(`/webhooks/${endpointId}`);
}
