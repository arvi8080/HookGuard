import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Activity,
  CheckCircle2,
  Clock3,
  Radio,
  RotateCcw,
  Send,
  XCircle
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import PageHeader from '../components/PageHeader';
import StatusBadge from '../components/StatusBadge';
import LoadingSkeleton from '../components/LoadingSkeleton';
import EmptyState from '../components/EmptyState';
import PrimaryButton from '../components/PrimaryButton';
import { listEndpoints } from '../services/endpointService';
import { listEvents } from '../services/eventService';
import { listDeliveries } from '../services/deliveryService';
import { summarizeDashboard } from '../utils/dashboardMetrics';
import { formatDate } from '../utils/format';
import { useAsync } from '../hooks/useAsync';

const STATUSES = ['succeeded', 'failed', 'pending', 'processing', 'retry_scheduled'];

async function loadDashboard() {
  const [endpointList, eventList, statusResults, recentDeliveries] = await Promise.all([
    listEndpoints({ page: 1, limit: 1 }),
    listEvents({ page: 1, limit: 1 }),
    Promise.all(STATUSES.map((status) =>
      listDeliveries({ page: 1, limit: 1, status })
    )),
    listDeliveries({ page: 1, limit: 100 })
  ]);
  const statusLists = Object.fromEntries(
    STATUSES.map((status, index) => [status, statusResults[index]])
  );
  return summarizeDashboard({ endpointList, eventList, statusLists, recentDeliveries });
}

function StatCard({ icon: Icon, label, value, note, tone }) {
  return (
    <article className="stat-card">
      <div className={`stat-icon stat-icon-${tone}`}><Icon size={19} /></div>
      <span className="stat-label">{label}</span>
      <div className="stat-value">{value.toLocaleString()}</div>
      <span className="stat-note">{note}</span>
    </article>
  );
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <strong>{label}</strong>
      {payload.map((item) => (
        <div key={item.dataKey} className="chart-tooltip-row">
          <span className={`chart-legend-dot ${item.dataKey}`} />
          {item.name}: <b>{item.value}</b>
        </div>
      ))}
    </div>
  );
}

export default function DashboardPage() {
  const { data, loading, error, reload } = useAsync(loadDashboard, []);
  const chartHasValues = useMemo(
    () => data?.chart.some((day) => day.successful > 0 || day.failed > 0) || false,
    [data]
  );

  return (
    <>
      <PageHeader
        eyebrow="YOUR WORKSPACE"
        title="Good to see you"
        description="A clear view of your webhook activity and delivery health."
        actions={<Link className="button button-primary" to="/events/new"><Activity size={17} /> Create event</Link>}
      />

      {loading && <LoadingSkeleton rows={5} className="dashboard-loading" />}
      {error && (
        <div className="error-panel" role="alert">
          <XCircle size={20} />
          <div><strong>Could not load your workspace</strong><p>{error}</p></div>
          <PrimaryButton variant="secondary" onClick={reload}>Try again</PrimaryButton>
        </div>
      )}

      {data && !error && (
        <>
          <section className="stats-grid" aria-label="Webhook metrics">
            <StatCard icon={Radio} label="Endpoints" value={data.endpoints} note="Registered endpoints" tone="blue" />
            <StatCard icon={Activity} label="Events" value={data.events} note="Events received" tone="violet" />
            <StatCard icon={CheckCircle2} label="Successful" value={data.deliveries.succeeded} note="Delivered successfully" tone="green" />
            <StatCard icon={XCircle} label="Failed" value={data.deliveries.failed} note="Final delivery failures" tone="red" />
            <StatCard
              icon={Clock3}
              label="Pending"
              value={data.deliveries.pending + data.deliveries.processing}
              note={`${data.deliveries.processing.toLocaleString()} currently processing`}
              tone="amber"
            />
            <StatCard icon={RotateCcw} label="Retry scheduled" value={data.deliveries.retry_scheduled} note="Waiting for next attempt" tone="teal" />
          </section>

          <section className="dashboard-grid">
            <article className="panel activity-chart-panel">
              <div className="panel-heading">
                <div>
                  <h2>Delivery activity</h2>
                  <p>Successful and failed deliveries · last 7 days</p>
                </div>
                <span className="chart-window">Latest 100 records</span>
              </div>
              {chartHasValues ? (
                <div className="chart-wrap">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.chart} barGap={5} margin={{ top: 14, right: 4, left: -20, bottom: 0 }}>
                      <CartesianGrid stroke="#edf0f5" vertical={false} />
                      <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#8b94a7', fontSize: 12 }} dy={8} />
                      <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: '#8b94a7', fontSize: 12 }} />
                      <Tooltip content={<ChartTooltip />} cursor={{ fill: '#f5f7fb' }} />
                      <Bar dataKey="successful" name="Successful" fill="#16a37b" radius={[4, 4, 0, 0]} maxBarSize={24} />
                      <Bar dataKey="failed" name="Failed" fill="#e56c72" radius={[4, 4, 0, 0]} maxBarSize={24} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="chart-empty">
                  <div className="chart-empty-mark"><Activity size={22} /></div>
                  <strong>No delivery activity yet</strong>
                  <span>Once events are delivered, real activity will appear here.</span>
                </div>
              )}
              <div className="chart-legend">
                <span><i className="chart-legend-dot successful" /> Successful</span>
                <span><i className="chart-legend-dot failed" /> Failed</span>
                <span className="chart-derived-note">Counts use the latest 100 delivery records.</span>
              </div>
            </article>

            <article className="panel quickstart-panel">
              <div className="panel-heading">
                <div><h2>Quick actions</h2><p>Keep your event pipeline moving</p></div>
              </div>
              <Link to="/endpoints/new" className="quick-action">
                <span className="quick-action-icon quick-blue"><Radio size={18} /></span>
                <span><strong>Add an endpoint</strong><small>Connect a destination URL</small></span>
                <ArrowRight size={17} />
              </Link>
              <Link to="/events/new" className="quick-action">
                <span className="quick-action-icon quick-violet"><Send size={18} /></span>
                <span><strong>Create an event</strong><small>Send a payload to an endpoint</small></span>
                <ArrowRight size={17} />
              </Link>
              <Link to="/deliveries" className="quick-action">
                <span className="quick-action-icon quick-green"><Activity size={18} /></span>
                <span><strong>Review deliveries</strong><small>Inspect attempts and status</small></span>
                <ArrowRight size={17} />
              </Link>
              <div className="quick-footnote">
                <ArrowUpRight size={15} />
                <span>All metrics are fetched from your HookGuard API.</span>
              </div>
            </article>
          </section>

          <section className="panel recent-panel">
            <div className="panel-heading">
              <div><h2>Recent deliveries</h2><p>The latest delivery records from your workspace</p></div>
              <Link to="/deliveries" className="text-link">View history <ArrowRight size={15} /></Link>
            </div>
            {data.recent.length ? (
              <div className="table-scroll">
                <table className="data-table">
                  <thead><tr><th>Delivery</th><th>Endpoint</th><th>Status</th><th>HTTP</th><th>Created</th></tr></thead>
                  <tbody>
                    {data.recent.slice(0, 6).map((delivery) => (
                      <tr key={delivery.id}>
                        <td>
                          <Link className="table-primary" to={`/deliveries/${delivery.deliveryId || delivery.id}`}>
                            {delivery.deliveryId || delivery.id}
                          </Link>
                        </td>
                        <td><span className="mono-id">{delivery.endpointId}</span></td>
                        <td><StatusBadge status={delivery.status} /></td>
                        <td>{delivery.httpStatusCode || '—'}</td>
                        <td className="muted-cell">{formatDate(delivery.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState
                title="No deliveries yet"
                description="Create an event to see delivery activity here."
                action={<Link className="button button-secondary" to="/events/new">Create an event <ArrowDownRight size={15} /></Link>}
              />
            )}
          </section>
        </>
      )}
    </>
  );
}
