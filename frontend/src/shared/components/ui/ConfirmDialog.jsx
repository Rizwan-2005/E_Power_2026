import { useState, useEffect } from 'react';
import Modal from './Modal.jsx';
import Button from './Button.jsx';
import Textarea from './Textarea.jsx';

export default function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title = 'Confirm action',
  description = 'Are you sure you want to proceed?',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  loading = false,
  requireReason = false,
  reasonLabel = 'Reason',
  reasonPlaceholder = 'Enter a brief reason (required)...',
}) {
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');

  useEffect(() => {
    if (open) {
      setReason('');
      setReasonError('');
    }
  }, [open]);

  const handleConfirm = () => {
    if (requireReason && reason.trim().length < 3) {
      setReasonError('Please provide a reason (at least 3 characters).');
      return;
    }
    onConfirm(reason.trim());
  };

  return (
    <Modal open={open} onClose={onClose} title={title} description={description}>
      {requireReason && (
        <div className="mb-5">
          <label className="block text-sm font-medium text-ink-primary mb-1.5">
            {reasonLabel} <span className="text-red-600">*</span>
          </label>
          <Textarea
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (reasonError) setReasonError('');
            }}
            placeholder={reasonPlaceholder}
            error={Boolean(reasonError)}
          />
          {reasonError && <p className="text-xs text-red-600 mt-1">{reasonError}</p>}
        </div>
      )}
      <div className="flex items-center justify-end gap-2.5">
        <Button variant="outline" size="sm" onClick={onClose} disabled={loading}>
          {cancelLabel}
        </Button>
        <Button variant={variant} size="sm" onClick={handleConfirm} loading={loading}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
