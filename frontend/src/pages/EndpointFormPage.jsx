import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Globe2, Radio, XCircle } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import PrimaryButton from '../components/PrimaryButton';
import LoadingSkeleton from '../components/LoadingSkeleton';
import { createEndpoint, getEndpoint, updateEndpoint } from '../services/endpointService';
import { getApiErrorMessage } from '../utils/apiError';
import { validateEndpointForm } from '../utils/validators';
import { useToast } from '../context/ToastContext';

export default function EndpointFormPage({ mode = 'create' }) {
  const { endpointId } = useParams();
  const editing = mode === 'edit';
  const navigate = useNavigate();
  const { notify } = useToast();
  const [form, setForm] = useState({ name: '', url: '', enabled: true });
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(editing);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!editing) return;
    setLoading(true);
    setError('');
    try {
      const endpoint = await getEndpoint(endpointId);
      setForm({ name: endpoint.name, url: endpoint.url, enabled: endpoint.enabled });
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [editing, endpointId]);

  useEffect(() => { load(); }, [load]);

  function changeField(name, value) {
    setForm((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: '' }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const errors = validateEndpointForm(form);
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;
    setSaving(true);
    setError('');
    const body = { name: form.name.trim(), url: form.url.trim() };
    if (editing) body.enabled = form.enabled;
    try {
      const endpoint = editing
        ? await updateEndpoint(endpointId, body)
        : await createEndpoint(body);
      notify(editing ? 'Endpoint updated.' : 'Endpoint created.');
      navigate(`/endpoints/${endpoint.id}`, { replace: true });
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingSkeleton rows={4} />;

  return (
    <>
      <PageHeader
        eyebrow={editing ? 'ENDPOINT SETTINGS' : 'NEW DESTINATION'}
        title={editing ? 'Edit endpoint' : 'Add endpoint'}
        description={editing ? 'Update your endpoint details and availability.' : 'Register a URL that can receive webhook events.'}
        actions={<Link className="button button-secondary" to={editing ? `/endpoints/${endpointId}` : '/endpoints'}><ArrowLeft size={16} /> Back</Link>}
      />
      {error && <div className="error-panel compact" role="alert"><XCircle size={19} /><p>{error}</p></div>}
      <div className="form-page-grid">
        <form className="panel form-panel" onSubmit={handleSubmit} noValidate>
          <div className="form-section-title"><span className="form-section-icon"><Radio size={18} /></span><div><h2>Endpoint details</h2><p>Use a public HTTP or HTTPS URL.</p></div></div>
          <label className="form-field">
            <span>Endpoint name <i>*</i></span>
            <input
              type="text"
              autoComplete="off"
              maxLength={100}
              value={form.name}
              onChange={(event) => changeField('name', event.target.value)}
              placeholder="e.g. Production order service"
              aria-invalid={Boolean(fieldErrors.name)}
            />
            {fieldErrors.name && <small className="field-error">{fieldErrors.name}</small>}
          </label>
          <label className="form-field">
            <span>Destination URL <i>*</i></span>
            <div className="input-with-icon input-white">
              <Globe2 size={17} />
              <input
                type="url"
                autoComplete="url"
                maxLength={2048}
                value={form.url}
                onChange={(event) => changeField('url', event.target.value)}
                placeholder="https://api.example.com/webhooks"
                aria-invalid={Boolean(fieldErrors.url)}
              />
            </div>
            {fieldErrors.url && <small className="field-error">{fieldErrors.url}</small>}
            <small className="field-hint">The backend also enforces SSRF protection when sending deliveries.</small>
          </label>

          {editing && (
            <div className="form-field">
              <span>Endpoint status</span>
              <label className="switch-row">
                <input type="checkbox" checked={form.enabled} onChange={(event) => changeField('enabled', event.target.checked)} />
                <span className="switch-control" aria-hidden="true" />
                <span><strong>{form.enabled ? 'Enabled' : 'Disabled'}</strong><small>{form.enabled ? 'Events may be delivered to this endpoint.' : 'New deliveries will not be sent to this endpoint.'}</small></span>
              </label>
            </div>
          )}

          <div className="form-actions">
            <Link to={editing ? `/endpoints/${endpointId}` : '/endpoints'} className="button button-secondary">Cancel</Link>
            <PrimaryButton type="submit" loading={saving}><Check size={16} /> {editing ? 'Save changes' : 'Create endpoint'}</PrimaryButton>
          </div>
        </form>
        <aside className="form-side-note">
          <div className="note-icon"><Globe2 size={18} /></div>
          <h3>Secure by default</h3>
          <p>HookGuard validates destination addresses before sending. Private and local network addresses are not available as delivery targets.</p>
          <div className="note-divider" />
          <small>Endpoint credentials should not be embedded in the URL.</small>
        </aside>
      </div>
    </>
  );
}
