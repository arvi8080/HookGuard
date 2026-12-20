import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Braces, Clock3, ExternalLink, Radio, Send, XCircle } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import PrimaryButton from '../components/PrimaryButton';
import StatusBadge from '../components/StatusBadge';
import LoadingSkeleton from '../components/LoadingSkeleton';
import { getEvent, deliverEvent } from '../services/eventService';
import { getEndpoint } from '../services/endpointService';
import { formatDate } from '../utils/format';
import { getApiErrorMessage } from '../utils/apiError';
import { useToast } from '../context/ToastContext';

export default function EventDetailsPage() {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const { notify } = useToast();
  const [event, setEvent] = useState(null);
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
      const loadedEvent = await getEvent(eventId);
      setEvent(loadedEvent);
      try {
        setEndpoint(await getEndpoint(loadedEvent.endpointId));
      } catch (requestError) {
        setEndpoint(null);
        setEndpointError(getApiErrorMessage(requestError));
      }
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => { load(); }, [load]);

  async function triggerDelivery() {
    setTriggering(true);
    try {
      const delivery = await deliverEvent(event.id);
      notify(`Delivery recorded with status: ${delivery.status}.`);
      navigate(`/deliveries/${delivery.deliveryId || delivery.id}`);
    } catch (requestError) {
      notify(getApiErrorMessage(requestError), 'error');
    } finally {
      setTriggering(false);
    }
  }

  if (loading) return <LoadingSkeleton rows={5} />;
  if (error) return <div className="error-panel" role="alert"><XCircle size={20} /><div><strong>Event could not be loaded</strong><p>{error}</p></div><PrimaryButton variant="secondary" onClick={load}>Retry</PrimaryButton></div>;
  if (!event) return null;

  return (
    <>
      <PageHeader
        eyebrow="EVENT DETAILS"
        title={event.eventType}
        description="Review the saved payload and manage its delivery."
        actions={<>
          <Link className="button button-secondary" to="/events"><ArrowLeft size={16} /> All events</Link>
          {endpoint?.enabled && (
            <PrimaryButton loading={triggering} onClick={triggerDelivery}><Send size={16} /> Send now</PrimaryButton>
          )}
        </>}
      />
      {endpointError && <div className="inline-alert" role="status">Endpoint information is unavailable: {endpointError}</div>}
      <section className="event-summary-grid">
        <article className="panel event-summary-card">
          <span className="event-summary-icon"><Braces size={18} /></span>
          <div><span>Event status</span><StatusBadge status={event.status} /></div>
        </article>
        <article className="panel event-summary-card">
          <span className="event-summary-icon"><Clock3 size={18} /></span>
          <div><span>Created</span><strong>{formatDate(event.createdAt)}</strong></div>
        </article>
        <article className="panel event-summary-card">
          <span className="event-summary-icon"><Radio size={18} /></span>
          <div><span>Endpoint</span>{endpoint ? <Link to={`/endpoints/${endpoint.id}`} className="table-primary">{endpoint.name}</Link> : <strong className="muted-cell">Unavailable</strong>}</div>
        </article>
      </section>

      <section className="event-detail-grid">
        <article className="panel event-payload-panel">
          <div className="panel-heading"><div><h2>Payload</h2><p>JSON data stored with this event</p></div><span className="payload-json-label"><Braces size={14} /> application/json</span></div>
          <pre className="payload-view"><code>{JSON.stringify(event.payload, null, 2)}</code></pre>
        </article>
        <aside className="panel event-meta-panel">
          <h2>Event information</h2>
          <div className="detail-property"><span>Event ID</span><code>{event.id}</code></div>
          <div className="detail-property"><span>Event type</span><strong className="event-type">{event.eventType}</strong></div>
          <div className="detail-property"><span>Endpoint ID</span>{endpoint ? <Link to={`/endpoints/${endpoint.id}`} className="table-primary">{event.endpointId} <ExternalLink size={13} /></Link> : <code>{event.endpointId}</code>}</div>
          {endpoint && (
            <div className="event-endpoint-state">
              <StatusBadge status={endpoint.enabled ? 'enabled' : 'disabled'} />
              <span>{endpoint.enabled ? 'Ready for delivery' : 'Enable this endpoint to trigger delivery.'}</span>
            </div>
          )}
          {!endpoint?.enabled && (
            <div className="note-callout"><span>Delivery was not triggered automatically when this event was created.</span></div>
          )}
        </aside>
      </section>
    </>
  );
}
