const STATUS_LABELS = {
  received: 'Received',
  pending: 'Pending',
  processing: 'Processing',
  retry_scheduled: 'Retry scheduled',
  succeeded: 'Succeeded',
  delivered: 'Delivered',
  failed: 'Failed',
  enabled: 'Enabled',
  disabled: 'Disabled'
};

export default function StatusBadge({ status }) {
  const safeStatus = STATUS_LABELS[status] ? status : 'unknown';
  return (
    <span className={`status-badge status-${safeStatus}`}>
      <span className="status-dot" />
      {STATUS_LABELS[safeStatus] || 'Unknown'}
    </span>
  );
}
