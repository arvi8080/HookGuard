import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, test, vi } from 'vitest';
import { ToastProvider } from '../context/ToastContext';
import EndpointFormPage from './EndpointFormPage';
import { createEndpoint } from '../services/endpointService';

vi.mock('../services/endpointService', () => ({
  createEndpoint: vi.fn(),
  getEndpoint: vi.fn(),
  updateEndpoint: vi.fn()
}));

function renderEndpointForm() {
  return render(
    <MemoryRouter initialEntries={['/endpoints/new']}>
      <ToastProvider>
        <Routes>
          <Route path="/endpoints/new" element={<EndpointFormPage />} />
          <Route path="/endpoints/:endpointId" element={<p>Endpoint created</p>} />
        </Routes>
      </ToastProvider>
    </MemoryRouter>
  );
}

test('rejects an invalid destination URL without creating an endpoint', async () => {
  const user = userEvent.setup();
  renderEndpointForm();
  await user.type(screen.getByLabelText(/Endpoint name/), 'Orders API');
  await user.type(screen.getByLabelText(/Destination URL/), 'not a URL');
  await user.click(screen.getByRole('button', { name: /Create endpoint/ }));

  expect(await screen.findByText('Enter a valid HTTP or HTTPS URL.')).toBeInTheDocument();
  expect(createEndpoint).not.toHaveBeenCalled();
});

test('creates an endpoint with validated form values', async () => {
  const user = userEvent.setup();
  createEndpoint.mockResolvedValue({ id: 'endpoint-1' });
  renderEndpointForm();
  await user.type(screen.getByLabelText(/Endpoint name/), 'Orders API');
  await user.type(screen.getByLabelText(/Destination URL/), 'https://hooks.example.com/orders');
  await user.click(screen.getByRole('button', { name: /Create endpoint/ }));

  await waitFor(() => expect(createEndpoint).toHaveBeenCalledWith({
    name: 'Orders API',
    url: 'https://hooks.example.com/orders'
  }));
  expect(await screen.findByText('Endpoint created')).toBeInTheDocument();
});
