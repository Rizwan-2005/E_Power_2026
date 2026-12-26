import { cnOverride } from '../../utils/cn.js';

export default function Card({ children, className = '', ...props }) {
  return (
    <div
      className={cnOverride(
        'bg-white rounded-2xl border border-gray-200 shadow-card',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}
