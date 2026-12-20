import { lazy, Suspense } from 'react';
import { Link, Navigate, Route, Routes } from 'react-router-dom';
import AppLayout from './layouts/AppLayout';
import ProtectedRoute from './components/ProtectedRoute';
import LoadingSkeleton from './components/LoadingSkeleton';

const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const DeliveriesPage = lazy(() => import('./pages/DeliveriesPage'));
const DeliveryDetailsPage = lazy(() => import('./pages/DeliveryDetailsPage'));
const EndpointDetailsPage = lazy(() => import('./pages/EndpointDetailsPage'));
const EndpointFormPage = lazy(() => import('./pages/EndpointFormPage'));
const EndpointsPage = lazy(() => import('./pages/EndpointsPage'));
const EventDetailsPage = lazy(() => import('./pages/EventDetailsPage'));
const EventFormPage = lazy(() => import('./pages/EventFormPage'));
const EventsPage = lazy(() => import('./pages/EventsPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));

function NotFoundPage() {
  return (
    <main className="not-found-page">
      <span className="not-found-code">404</span>
      <h1>Page not found</h1>
      <p>The page you requested does not exist.</p>
      <Link to="/" className="button button-primary">Back to dashboard</Link>
    </main>
  );
}

function ProtectedShell() {
  return (
    <ProtectedRoute>
      <AppLayout />
    </ProtectedRoute>
  );
}

export default function App() {
  return (
    <Suspense fallback={<div className="route-loading"><LoadingSkeleton rows={5} /></div>}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route element={<ProtectedShell />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/endpoints" element={<EndpointsPage />} />
          <Route path="/endpoints/new" element={<EndpointFormPage />} />
          <Route path="/endpoints/:endpointId" element={<EndpointDetailsPage />} />
          <Route path="/endpoints/:endpointId/edit" element={<EndpointFormPage mode="edit" />} />
          <Route path="/events" element={<EventsPage />} />
          <Route path="/events/new" element={<EventFormPage />} />
          <Route path="/events/:eventId" element={<EventDetailsPage />} />
          <Route path="/deliveries" element={<DeliveriesPage />} />
          <Route path="/deliveries/:deliveryId" element={<DeliveryDetailsPage />} />
        </Route>
        <Route path="/not-found" element={<NotFoundPage />} />
        <Route path="*" element={<Navigate to="/not-found" replace />} />
      </Routes>
    </Suspense>
  );
}
