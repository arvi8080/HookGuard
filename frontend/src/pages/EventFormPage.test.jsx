import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, test, vi } from 'vitest';
import { ToastProvider } from '../context/ToastContext';
import EventFormPage from './EventFormPage';
import { createEvent } from '../services/eventService';
import { listAllEndpoints } from '../services/endpointService';

vi.mock('../services/eventService', () => ({
  createEvent: vi.fn()
}));

vi.mock('../services/endpointService', () => ({
  listAllEndpoints: vi.fn()
}));

function renderEventForm() {
  return render(
    <MemoryRouter initialEntries={['/events/new']}>
      <ToastProvider>
        <Routes>
          <Route path="/events/new" element={<EventFormPage />} />
          <Route path="/events/:eventId" element={<p>Event details</p>} />
        </Routes>
      </ToastProvider>
    </MemoryRouter>
  );
}

test('validates JSON before submitting, then sends a parsed object payload', async () => {
  const user = userEvent.setup();
  listAllEndpoints.mockResolvedValue([{
    id: 'endpoint-1',
    name: 'Orders',
    url: 'https://hooks.example.com',
    enabled: true
  }]);
  createEvent.mockResolvedValue({ id: 'event-1' });
  renderEventForm();

  const payload = await screen.findByLabelText(/JSON payload/);
  fireEvent.change(payload, { target: { value: '{invalid' } });
  await user.click(screen.getByRole('button', { name: /Create event/ }));
  expect(await screen.findByText('Enter valid JSON before creating this event.')).toBeInTheDocument();
  expect(createEvent).not.toHaveBeenCalled();

  fireEvent.change(payload, { target: { value: '{"orderId":"ord-1"}' } });
  await user.click(screen.getByRole('button', { name: /Create event/ }));
  await waitFor(() => expect(createEvent).toHaveBeenCalledWith({
    endpointId: 'endpoint-1',
    eventType: 'order.created',
    payload: { orderId: 'ord-1' }
  }));
  expect(await screen.findByText('Event details')).toBeInTheDocument();
});
