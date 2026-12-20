import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, Clock3, RotateCcw, Send, XCircle } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import PrimaryButton from '../components/PrimaryButton';
import StatusBadge from '../components/StatusBadge';
import LoadingSkeleton from '../components/LoadingSkeleton';
import { getDelivery } from '../services/deliveryService';
import { getEndpoint } from '../services/endpointService';
import { deliverEvent } from '../services/eventService';
import { formatDate, formatDuration, formatRelative } from '../utils/format';
import { getApiErrorMessage } from '../utils/apiError';
import { useToast } from '../context/ToastContext';

export default function DeliveryDetailsPage() {
  const { deliveryId } = useParams();
  const navigate = useNavigate();
  const { notify } = useToast();
  const [delivery, setDelivery] = useState(null);
  const [endpoint, setEndpoint] = useState(null);
  const [loading, setLoading] = useState(true);
  const [triggering, setTriggering] = useState(false);
  const [error, setError] = useState('');
  const [endpointError, setEndpointError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setEndpointError('');
    try {
      const loadedDelivery = await getDelivery(deliveryId);
      setDelivery(loadedDelivery);
      try {
        setEndpoint(await getEndpoint(loadedDelivery.endpointId));
      } catch (requestError) {
        setEndpoint(null);
        setEndpointError(getApiErrorMessage(requestError));
      }
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [deliveryId]);

  useEffect(() => { load(); }, [load]);

  async function sendAgain() {
    setTriggering(true);
    try {
      const result = await deliverEvent(delivery.eventId);
      notify(`New delivery recorded with status: ${result.status}.`);
      navigate(`/deliveries/${result.deliveryId || result.id}`);
    } catch (requestError) {
      notify(getApiErrorMessage(requestError), 'error');
    } finally {
      setTriggering(false);
    }
  }

  if (loading) return <LoadingSkeleton rows={6} />;
  if (error) return <div className="error-panel" role="alert"><XCircle size={20} /><div><strong>Delivery could not be loaded</strong><p>{error}</p></div><PrimaryButton variant="secondary" onClick={load}>Retry</PrimaryButton></div>;
  if (!delivery) return null;

  const attempts = delivery.attempts || [];
  return (
    <>
      <PageHeader
        eyebrow="DELIVERY DETAIL"
        title="Delivery attempt"
        description={`Record ${delivery.deliveryId || delivery.id}`}
        actions={<>
          <Link className="button button-secondary" to="/deliveries"><ArrowLeft size={16} /> All deliveries</Link>
          {endpoint?.enabled && (
            <PrimaryButton loading={triggering} onClick={sendAgain}><RotateCcw size={16} /> Send event again</PrimaryButton>
          )}
        </>}
      />
      {endpointError && <div className="inline-alert" role="status">Endpoint information is unavailable: {endpointError}</div>}
      <section className="delivery-summary-grid">
        <article className="panel delivery-summary-card"><span className="delivery-summary-icon"><Clock3 size={18} /></span><div><span>Delivery status</span><StatusBadge status={delivery.status} /></div></article>
        <article className="panel delivery-summary-card"><span className="delivery-summary-icon"><ArrowUpRight size={18} /></span><div><span>HTTP response</span><strong>{delivery.httpStatusCode || 'No response'}</strong></div></article>
        <article className="panel delivery-summary-card"><span className="delivery-summary-icon"><RotateCcw size={18} /></span><div><span>Attempts</span><strong>{delivery.attemptCount ?? delivery.attemptNumber ?? 0}{delivery.maxAttempts ? ` / ${delivery.maxAttempts}` : ''}</strong></div></article>
      </section>

      {delivery.status === 'retry_scheduled' && delivery.nextAttemptAt && (
        <div className="retry-banner"><RotateCcw size={17} /><span>Next attempt is scheduled for <strong>{formatDate(delivery.nextAttemptAt)}</strong> ({formatRelative(delivery.nextAttemptAt)}).</span></div>
      )}

      {delivery.error && (
        <div className="delivery-error-panel">
          <XCircle size={18} />
          <div><strong>{delivery.error.code || 'Delivery error'}</strong><p>{delivery.error.message || 'The delivery could not be completed.'}</p></div>
        </div>
      )}

      <section className="delivery-detail-grid">
        <article className="panel attempts-panel">
          <div className="panel-heading"><div><h2>Attempt history</h2><p>HTTP status and sanitized outcome for each attempt</p></div><span className="attempt-count">{attempts.length} {attempts.length === 1 ? 'attempt' : 'attempts'}</span></div>
          {attempts.length ? (
            <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th>#</th><th>Status</th><th>HTTP</th><th>Duration</th><th>Started</th><th>Outcome</th></tr></thead>
                <tbody>
                  {attempts.map((attempt) => (
                    <tr key={`${attempt.attemptNumber}-${attempt.attemptedAt}`}>
                      <td><span className="attempt-number">{attempt.attemptNumber}</span></td>
                      <td><StatusBadge status={attempt.status} /></td>
                      <td>{attempt.httpStatusCode || '—'}</td>
                      <td>{formatDuration(attempt.responseTimeMs)}</td>
                      <td className="muted-cell">{formatDate(attempt.attemptedAt || attempt.completedAt)}</td>
                      <td>{attempt.error ? <span className="attempt-error" title={attempt.error.message}>{attempt.error.code}</span> : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <div className="inline-empty">No attempt details have been recorded for this delivery.</div>}
        </article>
        <aside className="panel delivery-meta-panel">
          <h2>Delivery information</h2>
          <div className="detail-property"><span>Delivery ID</span><code>{delivery.deliveryId || delivery.id}</code></div>
          <div className="detail-property"><span>Event</span><Link className="table-primary" to={`/events/${delivery.eventId}`}>{delivery.eventId}</Link></div>
          <div className="detail-property"><span>Endpoint</span>{endpoint ? <Link className="table-primary" to={`/endpoints/${endpoint.id}`}>{endpoint.name}</Link> : <code>{delivery.endpointId}</code>}</div>
          <div className="detail-property"><span>Created</span><strong>{formatDate(delivery.createdAt)}</strong></div>
          {delivery.completedAt && <div className="detail-property"><span>Completed</span><strong>{formatDate(delivery.completedAt)}</strong></div>}
          {delivery.nextAttemptAt && <div className="detail-property"><span>Next attempt</span><strong>{formatDate(delivery.nextAttemptAt)}</strong></div>}
          {endpoint?.enabled && (
            <div className="manual-send-note">
              <Send size={15} />
              <span>“Send event again” creates a new delivery record for the original event.</span>
            </div>
          )}
          {endpoint && !endpoint.enabled && (
            <div className="note-callout"><span>Manual delivery is unavailable while this endpoint is disabled.</span></div>
          )}
        </aside>
      </section>
    </>
  );
}
