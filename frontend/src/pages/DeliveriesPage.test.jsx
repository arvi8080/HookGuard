import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { expect, test, vi } from 'vitest';
import DeliveriesPage from './DeliveriesPage';
import { listDeliveries } from '../services/deliveryService';
import { listAllEndpoints } from '../services/endpointService';

vi.mock('../services/deliveryService', () => ({
  listDeliveries: vi.fn()
}));

vi.mock('../services/endpointService', () => ({
  listAllEndpoints: vi.fn()
}));

test('applies status filters and requests the next history page', async () => {
  const user = userEvent.setup();
  listAllEndpoints.mockResolvedValue([]);
  listDeliveries.mockImplementation(async ({ page }) => ({
    data: [{
      id: `record-${page}`,
      deliveryId: `delivery-${page}`,
      endpointId: 'endpoint-1',
      status: 'failed',
      createdAt: '2025-01-03T11:00:00.000Z',
      attempts: []
    }],
    meta: { page, limit: 10, total: 15, pages: 2 }
  }));

  render(
    <MemoryRouter>
      <DeliveriesPage />
    </MemoryRouter>
  );

  expect(await screen.findByText('delivery-1')).toBeInTheDocument();
  await user.selectOptions(screen.getByLabelText('Filter by delivery status'), 'failed');
  await waitFor(() => expect(listDeliveries).toHaveBeenLastCalledWith({
    page: 1,
    limit: 10,
    status: 'failed',
    endpointId: undefined
  }));
  await user.click(screen.getByRole('button', { name: 'Next page' }));
  await waitFor(() => expect(listDeliveries).toHaveBeenLastCalledWith({
    page: 2,
    limit: 10,
    status: 'failed',
    endpointId: undefined
  }));
});
