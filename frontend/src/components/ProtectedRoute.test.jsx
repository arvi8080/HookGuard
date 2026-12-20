import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import ProtectedRoute from './ProtectedRoute';
import { expect, test } from 'vitest';

test('redirects unauthenticated users to the login route', () => {
  render(
    <MemoryRouter initialEntries={['/private']}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<p>Sign in page</p>} />
          <Route
            path="/private"
            element={<ProtectedRoute><p>Private workspace</p></ProtectedRoute>}
          />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );

  expect(screen.getByText('Sign in page')).toBeInTheDocument();
  expect(screen.queryByText('Private workspace')).not.toBeInTheDocument();
});
