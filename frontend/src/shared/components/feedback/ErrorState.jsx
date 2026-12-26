import { AlertCircle, RotateCcw } from 'lucide-react';
import Button from '../ui/Button.jsx';

export default function ErrorState({
  title = 'Unable to load data',
  message = 'Please check your connection and try again.',
  onRetry,
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-10 px-4" role="alert">
      <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-700 flex items-center justify-center mb-3">
        <AlertCircle className="w-6 h-6" strokeWidth={1.75} />
      </div>
      <h3 className="text-base font-semibold text-ink-primary mb-1">{title}</h3>
      <p className="text-sm text-ink-secondary max-w-md mb-5">{message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RotateCcw className="w-4 h-4 mr-1.5" />
          Retry
        </Button>
      )}
    </div>
  );
}
