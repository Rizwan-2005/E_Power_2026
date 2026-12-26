import { forwardRef } from 'react';
import { cn } from '../../utils/cn.js';

const Textarea = forwardRef(function Textarea({ className = '', error = false, rows = 3, ...props }, ref) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      className={cn(
        'w-full px-3.5 py-2.5 rounded-lg border bg-white text-sm text-ink-primary placeholder:text-ink-muted transition-colors resize-y',
        'disabled:bg-gray-50 disabled:text-ink-muted disabled:cursor-not-allowed',
        error
          ? 'border-red-500 focus:border-red-600 focus:outline-none focus:ring-2 focus:ring-red-200'
          : 'border-gray-300 focus:border-brand-800 focus:outline-none focus:ring-2 focus:ring-brand-100',
        className,
      )}
      {...props}
    />
  );
});

export default Textarea;
