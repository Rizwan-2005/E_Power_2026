import { useEffect, useRef, useState } from 'react';
import { Loader2, MapPin, Search } from 'lucide-react';
import { apiClient } from '../../api/client.js';
import { ENDPOINTS } from '../../api/endpoints.js';

export default function LocationSearch({
  placeholder = 'Search address, area, or landmark...',
  onSelect,
  className = '',
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 3) {
      setResults([]);
      setError('');
      return undefined;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const res = await apiClient.get(
          `${ENDPOINTS.location.autocomplete}?text=${encodeURIComponent(trimmed)}&limit=5`,
        );
        setResults(res.data?.data?.items ?? []);
        setOpen(true);
      } catch (err) {
        setResults([]);
        setError(err.message || 'Address search is unavailable right now.');
        setOpen(true);
      } finally {
        setLoading(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const onOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative">
        <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={query}
          onFocus={() => results.length > 0 && setOpen(true)}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          className="w-full h-10 pl-9 pr-9 rounded-lg border border-gray-300 bg-white text-sm text-ink-primary focus:border-brand-800 focus:outline-none focus:ring-2 focus:ring-brand-100"
        />
        {loading && (
          <Loader2 className="w-4 h-4 text-brand-800 animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
        )}
      </div>

      {open && (error || results.length > 0) && (
        <div className="absolute left-0 right-0 mt-1.5 bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden z-[1000]">
          {error ? (
            <p className="p-3 text-xs text-amber-800 bg-amber-50">{error}</p>
          ) : (
            results.map((item, idx) => (
              <button
                key={item.place_id || `${item.lat}-${item.lon}-${idx}`}
                type="button"
                onClick={() => {
                  setQuery(item.formatted);
                  setOpen(false);
                  onSelect?.(item);
                }}
                className="w-full px-3.5 py-2.5 text-left hover:bg-brand-50 border-b last:border-b-0 border-gray-100 flex items-start gap-2"
              >
                <MapPin className="w-4 h-4 text-brand-800 mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-ink-primary truncate">
                    {item.address_line1 || item.formatted}
                  </p>
                  <p className="text-[11px] text-ink-muted truncate">{item.formatted}</p>
                </div>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
