import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Braces, Check, ChevronDown, Radio, XCircle } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import PrimaryButton from '../components/PrimaryButton';
import LoadingSkeleton from '../components/LoadingSkeleton';
import EmptyState from '../components/EmptyState';
import { useToast } from '../context/ToastContext';
import { createEvent } from '../services/eventService';
import { listAllEndpoints } from '../services/endpointService';
import { getApiErrorMessage } from '../utils/apiError';
import { parseEventPayload } from '../utils/validators';
import { EVENT_TYPES } from '../utils/constants';

const EMPTY_PAYLOAD = '{\n  \n}';

export default function EventFormPage() {
  const [endpoints, setEndpoints] = useState([]);
  const [selectedEndpoint, setSelectedEndpoint] = useState('');
  const [eventType, setEventType] = useState(EVENT_TYPES[0]);
  const [payloadText, setPayloadText] = useState(EMPTY_PAYLOAD);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [payloadError, setPayloadError] = useState('');
  const navigate = useNavigate();
  const { notify } = useToast();

  useEffect(() => {
    let active = true;
    listAllEndpoints()
      .then((items) => {
        if (!active) return;
        const enabled = items.filter((endpoint) => endpoint.enabled);
        setEndpoints(enabled);
        if (enabled.length) setSelectedEndpoint(enabled[0].id);
      })
      .catch((requestError) => {
        if (active) setError(getApiErrorMessage(requestError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  function formatJson() {
    try {
      setPayloadText(JSON.stringify(JSON.parse(payloadText), null, 2));
      setPayloadError('');
    } catch {
      setPayloadError('Fix the JSON syntax before formatting.');
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    const parsed = parseEventPayload(payloadText);
    if (!parsed.valid) {
      setPayloadError(parsed.error);
      return;
    }
    if (!selectedEndpoint) {
      setError('Select an enabled endpoint before creating an event.');
      return;
    }
    setPayloadError('');
    setSaving(true);
    try {
      const created = await createEvent({
        endpointId: selectedEndpoint,
        eventType,
        payload: parsed.payload
      });
      notify('Event created. No delivery has been triggered yet.');
      navigate(`/events/${created.id}`, { replace: true });
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingSkeleton rows={5} />;

  return (
    <>
      <PageHeader
        eyebrow="NEW EVENT"
        title="Create an event"
        description="Create a webhook event. Delivery starts only when you trigger it."
        actions={<Link className="button button-secondary" to="/events"><ArrowLeft size={16} /> All events</Link>}
      />
      {error && <div className="error-panel compact" role="alert"><XCircle size={19} /><p>{error}</p></div>}
      {!endpoints.length && !error ? (
        <section className="panel">
          <EmptyState
            title="No enabled endpoints"
            description="Create and enable an endpoint before adding events."
            action={<Link className="button button-primary" to="/endpoints/new"><Radio size={16} /> Add endpoint</Link>}
          />
        </section>
      ) : endpoints.length > 0 ? (
        <form className="event-form-layout" onSubmit={handleSubmit}>
          <section className="panel form-panel event-form-panel">
            <div className="form-section-title"><span className="form-section-icon"><Radio size={18} /></span><div><h2>Event details</h2><p>Choose an enabled endpoint and event type.</p></div></div>
            <label className="form-field">
              <span>Destination endpoint <i>*</i></span>
              <div className="select-wrap">
                <select value={selectedEndpoint} required onChange={(event) => setSelectedEndpoint(event.target.value)}>
                  {endpoints.map((endpoint) => <option value={endpoint.id} key={endpoint.id}>{endpoint.name} — {endpoint.url}</option>)}
                </select>
                <ChevronDown size={16} />
              </div>
              <small className="field-hint">Only enabled endpoints are shown.</small>
            </label>
            <label className="form-field">
              <span>Event type <i>*</i></span>
              <div className="select-wrap">
                <select value={eventType} required onChange={(event) => setEventType(event.target.value)}>
                  {EVENT_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
                </select>
                <ChevronDown size={16} />
              </div>
            </label>
            <div className="form-field">
              <div className="payload-label-row">
                <label htmlFor="event-payload">JSON payload <i>*</i></label>
                <button type="button" className="format-json-button" onClick={formatJson}><Braces size={15} /> Format JSON</button>
              </div>
              <textarea
                id="event-payload"
                className="code-editor"
                spellCheck="false"
                autoCapitalize="off"
                autoCorrect="off"
                value={payloadText}
                onChange={(event) => {
                  setPayloadText(event.target.value);
                  setPayloadError('');
                }}
                aria-invalid={Boolean(payloadError)}
                aria-describedby={payloadError ? 'payload-error' : 'payload-hint'}
              />
              {payloadError
                ? <small id="payload-error" className="field-error">{payloadError}</small>
                : <small id="payload-hint" className="field-hint">Payload must be a valid JSON object.</small>}
            </div>
            <div className="form-actions">
              <Link to="/events" className="button button-secondary">Cancel</Link>
              <PrimaryButton type="submit" loading={saving}><Check size={16} /> Create event</PrimaryButton>
            </div>
          </section>
          <aside className="form-side-note event-note">
            <div className="note-icon"><Braces size={18} /></div>
            <h3>Delivery is a separate step</h3>
            <p>Creating an event stores its payload. Nothing is sent to the endpoint until you choose to trigger delivery from the event page.</p>
            <div className="note-divider" />
            <small>Event creation does not report a delivery as successful.</small>
          </aside>
        </form>
      ) : null}
    </>
  );
}
