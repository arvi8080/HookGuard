import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, ArrowRight, Plus, XCircle } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import PrimaryButton from '../components/PrimaryButton';
import EmptyState from '../components/EmptyState';
import LoadingSkeleton from '../components/LoadingSkeleton';
import Pagination from '../components/Pagination';
import StatusBadge from '../components/StatusBadge';
import { listEvents } from '../services/eventService';
import { formatDate } from '../utils/format';
import { getApiErrorMessage } from '../utils/apiError';

const PAGE_SIZE = 10;

export default function EventsPage() {
  const [result, setResult] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setResult(await listEvents({ page, limit: PAGE_SIZE }));
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => { load(); }, [load]);
  const events = result?.data || [];
  const meta = result?.meta || { page: 1, pages: 1, total: events.length };

  return (
    <>
      <PageHeader
        eyebrow="EVENT STREAM"
        title="Events"
        description="Inspect events and send a delivery to their registered endpoint."
        actions={<Link className="button button-primary" to="/events/new"><Plus size={17} /> Create event</Link>}
      />
      {error && <div className="error-panel compact" role="alert"><XCircle size={19} /><p>{error}</p><PrimaryButton variant="secondary" onClick={load}>Retry</PrimaryButton></div>}
      <section className="panel listing-panel">
        <div className="panel-heading listing-heading">
          <div><h2>Recent events</h2><p>{meta.total.toLocaleString()} event{meta.total === 1 ? '' : 's'} in your workspace</p></div>
          <span className="table-total"><Activity size={15} /> Newest first</span>
        </div>
        {loading ? <LoadingSkeleton rows={5} /> : events.length ? (
          <>
            <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th>Event</th><th>Type</th><th>Endpoint</th><th>Status</th><th>Created</th><th /></tr></thead>
                <tbody>
                  {events.map((event) => (
                    <tr key={event.id}>
                      <td><Link to={`/events/${event.id}`} className="table-primary">{event.id}</Link></td>
                      <td><span className="event-type">{event.eventType}</span></td>
                      <td><span className="mono-id">{event.endpointId}</span></td>
                      <td><StatusBadge status={event.status} /></td>
                      <td className="muted-cell">{formatDate(event.createdAt)}</td>
                      <td className="align-right"><Link className="icon-button" to={`/events/${event.id}`} aria-label={`View event ${event.id}`}><ArrowRight size={16} /></Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={meta.page} pages={meta.pages} total={meta.total} onChange={setPage} />
          </>
        ) : (
          <EmptyState
            title="No events yet"
            description="Create an event with a JSON payload to start your delivery workflow."
            action={<Link className="button button-primary" to="/events/new"><Plus size={16} /> Create your first event</Link>}
          />
        )}
      </section>
    </>
  );
}
