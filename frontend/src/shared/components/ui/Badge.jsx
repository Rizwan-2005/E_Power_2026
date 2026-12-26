import { cn, cnOverride } from '../../utils/cn.js';

const TONE_CLASSES = {
  neutral: 'bg-gray-100 text-gray-700',
  success: 'bg-green-100 text-green-800',
  warning: 'bg-amber-100 text-amber-800',
  info: 'bg-blue-100 text-blue-800',
  danger: 'bg-red-100 text-red-800',
};

export default function Badge({ children, tone = 'neutral', className = '' }) {
  return (
    <span
      className={cnOverride(
        cn(
          'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium',
          TONE_CLASSES[tone] || TONE_CLASSES.neutral,
        ),
        className,
      )}
    >
      {children}
    </span>
  );
}
