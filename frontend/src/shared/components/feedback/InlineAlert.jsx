import { AlertCircle, CheckCircle2, Info, AlertTriangle } from 'lucide-react';
import { cn } from '../../utils/cn.js';

const STYLES = {
  error: { box: 'bg-red-50 border-red-200 text-red-800', Icon: AlertCircle },
  success: { box: 'bg-green-50 border-green-200 text-green-800', Icon: CheckCircle2 },
  warning: { box: 'bg-amber-50 border-amber-200 text-amber-800', Icon: AlertTriangle },
  info: { box: 'bg-blue-50 border-blue-200 text-blue-800', Icon: Info },
};

export default function InlineAlert({ tone = 'info', title, children, className = '' }) {
  const { box, Icon } = STYLES[tone] || STYLES.info;
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn('flex items-start gap-2.5 p-3.5 rounded-xl border text-sm', box, className)}
    >
      <Icon className="w-4 h-4 mt-0.5 shrink-0" strokeWidth={1.75} />
      <div>
        {title && <p className="font-semibold mb-0.5">{title}</p>}
        <div>{children}</div>
      </div>
    </div>
  );
}
