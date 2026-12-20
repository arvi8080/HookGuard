import { Inbox } from 'lucide-react';

export default function EmptyState({
  title = 'Nothing here yet',
  description = 'When there is activity, it will appear here.',
  action
}) {
  return (
    <div className="empty-state">
      <div className="empty-icon"><Inbox size={24} /></div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}
