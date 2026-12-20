import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { expect, test, vi } from 'vitest';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import ProtectedRoute from '../components/ProtectedRoute';
import LoginPage from './LoginPage';
import { login } from '../services/authService';

vi.mock('../services/authService', () => ({
  login: vi.fn(),
  register: vi.fn()
}));

test('signs in and returns to login when the session expires', async () => {
  const user = userEvent.setup();
  login.mockResolvedValue({
    token: 'test-token',
    user: { id: 'user-1', name: 'Alex Morgan', email: 'alex@example.com' }
  });

  render(
    <MemoryRouter initialEntries={['/login']}>
      <AuthProvider>
        <ToastProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route element={<ProtectedRoute><Outlet /></ProtectedRoute>}>
              <Route path="/" element={<p>Private workspace</p>} />
            </Route>
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </MemoryRouter>
  );

  await user.type(screen.getByLabelText('Email address'), 'alex@example.com');
  await user.type(screen.getByLabelText('Password'), 'secure-password');
  await user.click(screen.getByRole('button', { name: /Sign in/ }));

  expect(await screen.findByText('Private workspace')).toBeInTheDocument();
  expect(login).toHaveBeenCalledWith({
    email: 'alex@example.com',
    password: 'secure-password'
  });

  window.dispatchEvent(new CustomEvent('hookguard:auth-expired'));
  expect(await screen.findByText('Your session expired. Sign in again to continue.')).toBeInTheDocument();
});
