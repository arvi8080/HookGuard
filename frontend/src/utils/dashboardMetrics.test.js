import { summarizeDashboard } from './dashboardMetrics';
import { expect, test } from 'vitest';

test('summarizes real API totals and skips malformed delivery timestamps', () => {
  const summary = summarizeDashboard({
    endpointList: { meta: { total: 3 } },
    eventList: { meta: { total: 5 } },
    statusLists: {
      succeeded: { meta: { total: 4 } },
      failed: { meta: { total: 2 } },
      pending: { meta: { total: 1 } },
      processing: { meta: { total: 1 } },
      retry_scheduled: { meta: { total: 3 } }
    },
    recentDeliveries: {
      data: [
        { status: 'succeeded', createdAt: 'not-a-date' },
        { status: 'succeeded', createdAt: '2025-01-03T11:00:00.000Z' }
      ]
    },
    now: new Date('2025-01-03T14:00:00.000Z')
  });

  expect(summary.endpoints).toBe(3);
  expect(summary.events).toBe(5);
  expect(summary.deliveries.retry_scheduled).toBe(3);
  expect(summary.chart.reduce((count, day) => count + day.successful, 0)).toBe(1);
});
