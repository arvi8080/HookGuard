import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronDown, Filter, Send, XCircle } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import PrimaryButton from '../components/PrimaryButton';
import EmptyState from '../components/EmptyState';
import LoadingSkeleton from '../components/LoadingSkeleton';
import Pagination from '../components/Pagination';
import StatusBadge from '../components/StatusBadge';
import { listAllEndpoints } from '../services/endpointService';
import { listDeliveries } from '../services/deliveryService';
import { getApiErrorMessage } from '../utils/apiError';
import { formatDate, formatDuration } from '../utils/format';
import { DELIVERY_STATUSES } from '../utils/constants';

const PAGE_SIZE = 10;

export default function DeliveriesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const endpointId = searchParams.get('endpointId') || '';
  const [status, setStatus] = useState('');
  const [result, setResult] = useState(null);
  const [endpoints, setEndpoints] = useState([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [endpointError, setEndpointError] = useState('');

  useEffect(() => {
    let active = true;
    listAllEndpoints()
      .then((items) => { if (active) setEndpoints(items); })
      .catch((requestError) => { if (active) setEndpointError(getApiErrorMessage(requestError)); });
    return () => { active = false; };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setResult(await listDeliveries({
        page,
        limit: PAGE_SIZE,
        status: status || undefined,
        endpointId: endpointId || undefined
      }));
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [page, status, endpointId]);

  useEffect(() => { load(); }, [load]);

  function changeEndpoint(value) {
    setPage(1);
    const params = new URLSearchParams(searchParams);
    if (value) params.set('endpointId', value);
    else params.delete('endpointId');
    setSearchParams(params, { replace: true });
  }

  function changeStatus(value) {
    setPage(1);
    setStatus(value);
  }

  const deliveries = result?.data || [];
  const meta = result?.meta || { page: 1, pages: 1, total: deliveries.length };

  return (
    <>
      <PageHeader
        eyebrow="DELIVERY MONITORING"
        title="Deliveries"
        description="Track outcomes, retry schedules, and individual delivery attempts."
        actions={<span className="delivery-live-tag"><span /> History from your API</span>}
      />
      {error && <div className="error-panel compact" role="alert"><XCircle size={19} /><p>{error}</p><PrimaryButton variant="secondary" onClick={load}>Retry</PrimaryButton></div>}
      <section className="panel listing-panel">
        <div className="panel-heading listing-heading">
          <div><h2>Delivery history</h2><p>{meta.total.toLocaleString()} matching delivery{meta.total === 1 ? '' : 'ies'}</p></div>
          <div className="filter-toolbar">
            <label className="filter-label"><Filter size={15} /><span>Status</span>
              <span className="select-wrap select-wrap-compact">
                <select value={status} onChange={(event) => changeStatus(event.target.value)} aria-label="Filter by delivery status">
                  <option value="">All statuses</option>
                  {DELIVERY_STATUSES.map((item) => <option value={item} key={item}>{item.replace('_', ' ')}</option>)}
                </select>
                <ChevronDown size={14} />
              </span>
            </label>
            <label className="filter-label"><Send size={14} /><span>Endpoint</span>
              <span className="select-wrap select-wrap-compact endpoint-filter-select">
                <select value={endpointId} onChange={(event) => changeEndpoint(event.target.value)} aria-label="Filter by endpoint">
                  <option value="">All endpoints</option>
                  {endpoints.map((endpoint) => <option value={endpoint.id} key={endpoint.id}>{endpoint.name}</option>)}
                </select>
                <ChevronDown size={14} />
              </span>
            </label>
          </div>
        </div>
        {endpointError && <p className="field-hint filter-hint">Endpoint names could not be loaded: {endpointError} — showing IDs where needed.</p>}
        {loading ? <LoadingSkeleton rows={5} /> : deliveries.length ? (
          <>
            <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th>Delivery ID</th><th>Endpoint</th><th>Status</th><th>HTTP</th><th>Duration</th><th>Attempts</th><th>Created</th></tr></thead>
                <tbody>
                  {deliveries.map((delivery) => (
                    <tr key={delivery.id}>
                      <td><Link to={`/deliveries/${delivery.deliveryId || delivery.id}`} className="table-primary">{delivery.deliveryId || delivery.id}</Link></td>
                      <td>
                        <Link className="delivery-endpoint-cell" to={`/endpoints/${delivery.endpointId}`}>
                          <span>{endpoints.find((endpoint) => endpoint.id === delivery.endpointId)?.name || 'Endpoint'}</span>
                          <small className="mono-id">{delivery.endpointId}</small>
                        </Link>
                      </td>
                      <td><StatusBadge status={delivery.status} /></td>
                      <td>{delivery.httpStatusCode || '—'}</td>
                      <td>{formatDuration(delivery.responseTimeMs)}</td>
                      <td>{delivery.attemptCount ?? delivery.attemptNumber ?? 0}{delivery.maxAttempts ? <small className="muted-cell"> / {delivery.maxAttempts}</small> : null}</td>
                      <td className="muted-cell">{formatDate(delivery.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={meta.page} pages={meta.pages} total={meta.total} onChange={setPage} />
          </>
        ) : (
          <EmptyState
            title={status || endpointId ? 'No matching deliveries' : 'No delivery history yet'}
            description={status || endpointId ? 'Try changing or clearing the selected filters.' : 'Trigger an event delivery to see its attempts and outcome here.'}
            action={status || endpointId ? <PrimaryButton variant="secondary" onClick={() => { changeStatus(''); changeEndpoint(''); }}>Clear filters</PrimaryButton> : null}
          />
        )}
      </section>
    </>
  );
}
