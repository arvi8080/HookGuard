import { AlertTriangle, X } from 'lucide-react';
import PrimaryButton from './PrimaryButton';

export default function ConfirmDialog({
  title,
  description,
  confirmLabel = 'Delete',
  loading = false,
  onCancel,
  onConfirm
}) {
  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={onCancel}>
      <section
        className="confirm-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button type="button" className="dialog-close" aria-label="Close dialog" onClick={onCancel}>
          <X size={18} />
        </button>
        <div className="dialog-warning"><AlertTriangle size={22} /></div>
        <h2 id="confirm-title">{title}</h2>
        <p>{description}</p>
        <div className="dialog-actions">
          <PrimaryButton variant="secondary" onClick={onCancel}>Cancel</PrimaryButton>
          <PrimaryButton variant="danger" loading={loading} onClick={onConfirm}>
            {confirmLabel}
          </PrimaryButton>
        </div>
      </section>
    </div>
  );
}
