import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, Pencil, Plus, Radio, Trash2, XCircle } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import PrimaryButton from '../components/PrimaryButton';
import StatusBadge from '../components/StatusBadge';
import EmptyState from '../components/EmptyState';
import LoadingSkeleton from '../components/LoadingSkeleton';
import Pagination from '../components/Pagination';
import ConfirmDialog from '../components/ConfirmDialog';
import { useToast } from '../context/ToastContext';
import { deleteEndpoint, listEndpoints, updateEndpoint } from '../services/endpointService';
import { getApiErrorMessage } from '../utils/apiError';
import { formatDate } from '../utils/format';

const PAGE_SIZE = 10;

export default function EndpointsPage() {
  const [result, setResult] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [deleting, setDeleting] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const { notify } = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const nextResult = await listEndpoints({ page, limit: PAGE_SIZE });
      setResult(nextResult);
      if (page > 1 && page > nextResult.meta.pages) {
        setPage(Math.max(nextResult.meta.pages, 1));
      }
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => { load(); }, [load]);

  async function toggleEndpoint(endpoint) {
    setBusyId(endpoint.id);
    try {
      await updateEndpoint(endpoint.id, { enabled: !endpoint.enabled });
      notify(endpoint.enabled ? 'Endpoint disabled.' : 'Endpoint enabled.');
      await load();
    } catch (requestError) {
      notify(getApiErrorMessage(requestError), 'error');
    } finally {
      setBusyId('');
    }
  }

  async function confirmDelete() {
    setDeleteLoading(true);
    try {
      await deleteEndpoint(deleting.id);
      setDeleting(null);
      notify('Endpoint deleted.');
      await load();
    } catch (requestError) {
      notify(getApiErrorMessage(requestError), 'error');
    } finally {
      setDeleteLoading(false);
    }
  }

  async function copyUrl(url) {
    try {
      await navigator.clipboard.writeText(url);
      notify('Endpoint URL copied.');
    } catch {
      notify('Could not access the clipboard. Copy the URL manually.', 'error');
    }
  }

  const endpoints = result?.data || [];
  const meta = result?.meta || { page: 1, pages: 1, total: endpoints.length };

  return (
    <>
      <PageHeader
        eyebrow="DESTINATIONS"
        title="Endpoints"
        description="Manage the URLs that receive your webhook events."
        actions={<Link className="button button-primary" to="/endpoints/new"><Plus size={17} /> Add endpoint</Link>}
      />
      {error && <div className="error-panel compact" role="alert"><XCircle size={19} /><p>{error}</p><PrimaryButton variant="secondary" onClick={load}>Retry</PrimaryButton></div>}
      <section className="panel listing-panel">
        <div className="panel-heading listing-heading">
          <div><h2>Your endpoints</h2><p>{meta.total.toLocaleString()} registered destination{meta.total === 1 ? '' : 's'}</p></div>
          <span className="table-total"><span className="status-dot status-dot-green" /> {endpoints.filter((endpoint) => endpoint.enabled).length} enabled on this page</span>
        </div>
        {loading ? <LoadingSkeleton rows={5} /> : endpoints.length ? (
          <>
            <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th>Endpoint</th><th>URL</th><th>Status</th><th>Created</th><th className="align-right">Actions</th></tr></thead>
                <tbody>
                  {endpoints.map((endpoint) => (
                    <tr key={endpoint.id}>
                      <td>
                        <Link to={`/endpoints/${endpoint.id}`} className="endpoint-name-cell">
                          <span className="table-icon"><Radio size={16} /></span>
                          <span><strong className="table-primary">{endpoint.name}</strong><small className="mono-id">{endpoint.id}</small></span>
                        </Link>
                      </td>
                      <td>
                        <div className="url-cell">
                          <span title={endpoint.url}>{endpoint.url}</span>
                          <button type="button" className="subtle-icon-button" aria-label={`Copy ${endpoint.name} URL`} onClick={() => copyUrl(endpoint.url)}>
                            <Copy size={14} />
                          </button>
                        </div>
                      </td>
                      <td><StatusBadge status={endpoint.enabled ? 'enabled' : 'disabled'} /></td>
                      <td className="muted-cell">{formatDate(endpoint.createdAt)}</td>
                      <td className="align-right">
                        <div className="row-actions">
                          <PrimaryButton
                            variant="quiet"
                            loading={busyId === endpoint.id}
                            aria-label={`${endpoint.enabled ? 'Disable' : 'Enable'} ${endpoint.name}`}
                            onClick={() => toggleEndpoint(endpoint)}
                          >
                            {endpoint.enabled ? <Check size={16} /> : <XCircle size={16} />}
                          </PrimaryButton>
                          <Link className="icon-button" to={`/endpoints/${endpoint.id}/edit`} aria-label={`Edit ${endpoint.name}`}><Pencil size={15} /></Link>
                          <button type="button" className="icon-button icon-danger" aria-label={`Delete ${endpoint.name}`} onClick={() => setDeleting(endpoint)}><Trash2 size={15} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={meta.page} pages={meta.pages} total={meta.total} onChange={setPage} />
          </>
        ) : (
          <EmptyState
            title="No endpoints yet"
            description="Add a destination URL to start connecting your webhook events."
            action={<Link className="button button-primary" to="/endpoints/new"><Plus size={16} /> Add your first endpoint</Link>}
          />
        )}
      </section>

      {deleting && (
        <ConfirmDialog
          title={`Delete ${deleting.name}?`}
          description="This endpoint will no longer be available for new events. Existing delivery history is not changed."
          loading={deleteLoading}
          onCancel={() => !deleteLoading && setDeleting(null)}
          onConfirm={confirmDelete}
        />
      )}
    </>
  );
}
