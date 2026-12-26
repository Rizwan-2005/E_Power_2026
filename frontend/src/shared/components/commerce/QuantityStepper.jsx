import { Minus, Plus } from 'lucide-react';

export default function QuantityStepper({ value, onChange, max = 99, disabled = false }) {
  return (
    <div className="inline-flex items-center rounded-lg border border-brand-800 bg-brand-50 text-brand-900 overflow-hidden h-8">
      <button
        type="button"
        onClick={() => onChange(value - 1)}
        disabled={disabled}
        aria-label="Decrease quantity"
        className="w-8 h-full flex items-center justify-center hover:bg-brand-100 disabled:opacity-40 transition-colors"
      >
        <Minus className="w-3.5 h-3.5" />
      </button>
      <span className="w-8 text-center text-xs font-bold tabular-nums">{value}</span>
      <button
        type="button"
        onClick={() => onChange(value + 1)}
        disabled={disabled || value >= max}
        aria-label="Increase quantity"
        className="w-8 h-full flex items-center justify-center hover:bg-brand-100 disabled:opacity-40 transition-colors"
      >
        <Plus className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
