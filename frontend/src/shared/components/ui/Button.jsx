import { Loader2 } from 'lucide-react';
import { cn, cnOverride } from '../../utils/cn.js';

const VARIANT_CLASSES = {
  primary: 'bg-brand-800 text-white hover:bg-brand-700 active:bg-brand-900 border border-transparent shadow-card',
  secondary: 'bg-surface-subtle text-ink-primary hover:bg-gray-200 border border-transparent',
  light: 'bg-white text-brand-900 hover:bg-green-50 border border-transparent shadow-md',
  outline: 'bg-white text-ink-primary border border-gray-300 hover:bg-gray-50',
  ghost: 'bg-transparent text-ink-secondary hover:bg-gray-100 hover:text-ink-primary border border-transparent',
  danger: 'bg-red-700 text-white hover:bg-red-800 border border-transparent shadow-card',
};

const SIZE_CLASSES = {
  sm: 'h-9 px-3 text-sm rounded-lg',
  md: 'h-10 px-4 text-sm rounded-lg',
  lg: 'h-12 px-5 text-base rounded-xl',
};

export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  className = '',
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cnOverride(
        cn(
          'inline-flex items-center justify-center font-medium transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap',
          VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary,
          SIZE_CLASSES[size] || SIZE_CLASSES.md,
        ),
        className,
      )}
      {...props}
    >
      {loading && <Loader2 className="w-4 h-4 mr-2 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}
