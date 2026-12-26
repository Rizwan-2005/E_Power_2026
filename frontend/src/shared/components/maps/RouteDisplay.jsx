import { Polyline } from 'react-leaflet';
import { Clock, Route } from 'lucide-react';

export function RouteLine({ route }) {
  const coords = route?.coordinates || [];
  if (coords.length < 2) return null;
  return (
    <Polyline
      positions={coords}
      pathOptions={{ color: '#0F5132', weight: 5, opacity: 0.85 }}
    />
  );
}

export default function RouteDisplay({ route, loading = false, error = '', onRetry }) {
  if (loading) {
    return (
      <div className="p-3 rounded-xl bg-surface-subtle text-xs text-ink-secondary">
        Calculating route via Geoapify...
      </div>
    );
  }
  if (error) {
    return (
      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center justify-between gap-2">
        <span>{error}</span>
        {onRetry && (
          <button type="button" onClick={onRetry} className="font-semibold underline shrink-0">
            Retry
          </button>
        )}
      </div>
    );
  }
  if (!route) return null;

  return (
    <div className="flex flex-wrap items-center gap-4 p-3 rounded-xl bg-brand-50 border border-brand-200 text-xs text-brand-900">
      <span className="inline-flex items-center gap-1.5 font-semibold">
        <Route className="w-4 h-4 text-brand-800" />
        Distance: {route.distance_km} km
      </span>
      {route.duration_minutes != null && (
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <Clock className="w-4 h-4 text-brand-800" />
          Est. travel time: ~{Math.round(route.duration_minutes)} min
        </span>
      )}
      <span className="text-[11px] text-brand-800/80 capitalize">Mode: {route.mode}</span>
    </div>
  );
}
