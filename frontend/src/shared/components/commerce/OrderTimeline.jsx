import { CheckCircle2, Circle, XCircle } from 'lucide-react';
import { cn } from '../../utils/cn.js';
import { formatDateTime } from '../../utils/format.js';

const STEPS = [
  { key: 'PLACED', label: 'Placed' },
  { key: 'ACCEPTED', label: 'Accepted' },
  { key: 'PACKED', label: 'Packed' },
  { key: 'ASSIGNED', label: 'Assigned' },
  { key: 'PICKED_UP', label: 'Picked Up' },
  { key: 'OUT_FOR_DELIVERY', label: 'On the Way' },
  { key: 'DELIVERED', label: 'Delivered' },
];

const TERMINAL_NEGATIVE = new Set(['REJECTED', 'CANCELLED', 'PAYMENT_FAILED', 'DELIVERY_FAILED', 'RETURNED']);

export function orderStatusTone(status) {
  if (status === 'DELIVERED') return 'success';
  if (TERMINAL_NEGATIVE.has(status)) return 'danger';
  if (status === 'PENDING_PAYMENT' || status === 'PLACED') return 'warning';
  return 'info';
}

export default function OrderTimeline({ status, history = [] }) {
  const isNegative = TERMINAL_NEGATIVE.has(status);
  const currentIdx = STEPS.findIndex((s) => s.key === status);

  return (
    <div className="space-y-5">
      {isNegative ? (
        <div className="flex items-center gap-3 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm font-medium">
          <XCircle className="w-5 h-5 shrink-0" />
          <span>Order status: {status.replaceAll('_', ' ')}</span>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {STEPS.map((step, idx) => {
            const done = currentIdx >= idx;
            const current = currentIdx === idx;
            return (
              <div
                key={step.key}
                className={cn(
                  'p-2.5 rounded-xl border text-center transition-colors',
                  done
                    ? current
                      ? 'bg-brand-800 border-brand-800 text-white'
                      : 'bg-brand-50 border-brand-200 text-brand-900'
                    : 'bg-white border-gray-200 text-ink-muted',
                )}
              >
                <div className="flex justify-center mb-1">
                  {done ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : (
                    <Circle className="w-4 h-4 opacity-50" />
                  )}
                </div>
                <p className="text-[11px] font-semibold leading-tight">{step.label}</p>
              </div>
            );
          })}
        </div>
      )}

      {history.length > 0 && (
        <div className="space-y-2 border-t border-gray-100 pt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
            Status History
          </p>
          <div className="space-y-2">
            {history.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between text-xs gap-1 py-1.5 border-b last:border-b-0 border-gray-100"
              >
                <div>
                  <span className="font-semibold text-ink-primary">
                    {entry.to_status.replaceAll('_', ' ')}
                  </span>
                  {entry.note && <span className="text-ink-secondary ml-2">— {entry.note}</span>}
                </div>
                <span className="text-ink-muted whitespace-nowrap">
                  {formatDateTime(entry.created_at)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
