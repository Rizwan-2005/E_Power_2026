import { forwardRef } from 'react';
import { cn } from '../../utils/cn.js';

const Select = forwardRef(function Select({ className = '', error = false, children, ...props }, ref) {
  return (
    <select
      ref={ref}
      className={cn(
        'w-full h-10 px-3 rounded-lg border bg-white text-sm text-ink-primary transition-colors',
        'disabled:bg-gray-50 disabled:text-ink-muted disabled:cursor-not-allowed',
        error
          ? 'border-red-500 focus:border-red-600 focus:outline-none focus:ring-2 focus:ring-red-200'
          : 'border-gray-300 focus:border-brand-800 focus:outline-none focus:ring-2 focus:ring-brand-100',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
});

export default Select;
