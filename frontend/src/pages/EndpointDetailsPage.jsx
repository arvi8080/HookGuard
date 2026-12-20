import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Copy, Pencil, Radio, XCircle } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import PrimaryButton from '../components/PrimaryButton';
import StatusBadge from '../components/StatusBadge';
import LoadingSkeleton from '../components/LoadingSkeleton';
import { getEndpoint } from '../services/endpointService';
import { listDeliveries } from '../services/deliveryService';
import { formatDate } from '../utils/format';
import { getApiErrorMessage } from '../utils/apiError';
import { useToast } from '../context/ToastContext';

export default function EndpointDetailsPage() {
  const { endpointId } = useParams();
  const { notify } = useToast();
  const [endpoint, setEndpoint] = useState(null);
  const [deliveries, setDeliveries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [endpointResult, deliveryResult] = await Promise.all([
        getEndpoint(endpointId),
        listDeliveries({ page: 1, limit: 5, endpointId })
      ]);
      setEndpoint(endpointResult);
      setDeliveries(deliveryResult.data);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [endpointId]);

  useEffect(() => { load(); }, [load]);

  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(endpoint.url);
      notify('Endpoint URL copied.');
    } catch {
      notify('Could not access the clipboard.', 'error');
    }
  }

  if (loading) return <LoadingSkeleton rows={5} />;
  if (error) return <div className="error-panel" role="alert"><XCircle size={20} /><div><strong>Endpoint could not be loaded</strong><p>{error}</p></div><PrimaryButton variant="secondary" onClick={load}>Retry</PrimaryButton></div>;
  if (!endpoint) return null;

  return (
    <>
      <PageHeader
        eyebrow="ENDPOINT DETAILS"
        title={endpoint.name}
        description="Endpoint configuration and recent delivery activity."
        actions={<>
          <Link className="button button-secondary" to="/endpoints"><ArrowLeft size={16} /> All endpoints</Link>
          <Link className="button button-primary" to={`/endpoints/${endpoint.id}/edit`}><Pencil size={16} /> Edit endpoint</Link>
        </>}
      />
      <section className="detail-grid">
        <article className="panel endpoint-overview">
          <div className="panel-heading"><div><h2>Configuration</h2><p>Current endpoint settings</p></div><StatusBadge status={endpoint.enabled ? 'enabled' : 'disabled'} /></div>
          <div className="detail-property">
            <span>Destination URL</span>
            <div className="endpoint-url-detail">
              <span>{endpoint.url}</span>
              <button type="button" className="icon-button" onClick={copyUrl} aria-label="Copy endpoint URL"><Copy size={15} /></button>
            </div>
          </div>
          <div className="detail-properties">
            <div className="detail-property"><span>Endpoint ID</span><code>{endpoint.id}</code></div>
            <div className="detail-property"><span>Created</span><strong>{formatDate(endpoint.createdAt)}</strong></div>
            <div className="detail-property"><span>Last updated</span><strong>{formatDate(endpoint.updatedAt)}</strong></div>
          </div>
        </article>
        <article className="panel endpoint-health">
          <div className="health-mark"><Radio size={21} /></div>
          <h2>{endpoint.enabled ? 'Ready to receive events' : 'Endpoint is disabled'}</h2>
          <p>{endpoint.enabled ? 'Events routed to this destination can be delivered while the endpoint remains enabled.' : 'Enable this endpoint before triggering event delivery.'}</p>
          <Link className="text-link" to={`/endpoints/${endpoint.id}/edit`}>Manage endpoint <Pencil size={14} /></Link>
        </article>
      </section>

      <section className="panel recent-panel endpoint-recent">
        <div className="panel-heading">
          <div><h2>Recent deliveries</h2><p>Recent deliveries sent to this endpoint</p></div>
          <Link className="text-link" to={`/deliveries?endpointId=${endpoint.id}`}>View all <span>→</span></Link>
        </div>
        {deliveries.length ? (
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Delivery</th><th>Status</th><th>HTTP</th><th>Attempts</th><th>Created</th></tr></thead>
              <tbody>
                {deliveries.map((delivery) => (
                  <tr key={delivery.id}>
                    <td><Link className="table-primary" to={`/deliveries/${delivery.deliveryId || delivery.id}`}>{delivery.deliveryId || delivery.id}</Link></td>
                    <td><StatusBadge status={delivery.status} /></td>
                    <td>{delivery.httpStatusCode || '—'}</td>
                    <td>{delivery.attemptCount ?? delivery.attemptNumber ?? '—'}</td>
                    <td className="muted-cell">{formatDate(delivery.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="inline-empty">No delivery records for this endpoint yet.</div>}
      </section>
    </>
  );
}
