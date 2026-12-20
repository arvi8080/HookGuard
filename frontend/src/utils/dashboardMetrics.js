const DELIVERY_STATUSES = [
  'succeeded',
  'failed',
  'pending',
  'processing',
  'retry_scheduled'
];

export function summarizeDashboard({
  endpointList,
  eventList,
  statusLists,
  recentDeliveries,
  now = new Date()
}) {
  const statusTotals = Object.fromEntries(
    DELIVERY_STATUSES.map((status) => [status, statusLists[status]?.meta?.total || 0])
  );
  const days = Array.from({ length: 7 }, (_, index) => {
    const current = new Date(now);
    const date = new Date(Date.UTC(
      current.getUTCFullYear(),
      current.getUTCMonth(),
      current.getUTCDate() - (6 - index)
    ));
    return {
      key: date.toISOString().slice(0, 10),
      label: new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(date),
      successful: 0,
      failed: 0
    };
  });
  const byDay = new Map(days.map((day) => [day.key, day]));

  for (const delivery of recentDeliveries?.data || []) {
    if (!['succeeded', 'failed'].includes(delivery.status)) continue;
    const createdAt = new Date(delivery.createdAt);
    if (Number.isNaN(createdAt.getTime())) continue;
    const key = createdAt.toISOString().slice(0, 10);
    const day = byDay.get(key);
    if (day) day[delivery.status === 'succeeded' ? 'successful' : 'failed'] += 1;
  }

  return {
    endpoints: endpointList?.meta?.total || 0,
    events: eventList?.meta?.total || 0,
    deliveries: statusTotals,
    recent: recentDeliveries?.data || [],
    chart: days
  };
}
