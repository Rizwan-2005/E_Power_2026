import { Loader2 } from 'lucide-react';

export default function LoadingSpinner({ label = 'Loading...' }) {
  return (
    <div className="flex flex-col items-center justify-center py-10 text-ink-muted" role="status">
      <Loader2 className="w-6 h-6 animate-spin text-brand-800 mb-2" aria-hidden="true" />
      <span className="text-sm font-medium">{label}</span>
    </div>
  );
}
