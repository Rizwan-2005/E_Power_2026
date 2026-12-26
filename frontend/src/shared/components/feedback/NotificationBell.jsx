import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { apiClient } from '../../api/client.js';
import { ENDPOINTS } from '../../api/endpoints.js';
import { formatDateTime } from '../../utils/format.js';

export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const ref = useRef(null);

  const load = useCallback(async () => {
    try {
      const res = await apiClient.get(ENDPOINTS.notifications.list);
      setItems(res.data?.data?.items ?? []);
      setUnread(res.data?.data?.unread_count ?? 0);
    } catch {
      // Fail silently in header badge
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const onDoc = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const markRead = async (id) => {
    try {
      await apiClient.post(ENDPOINTS.notifications.markRead(id));
      await load();
    } catch {
      // Ignore
    }
  };

  const markAllRead = async () => {
    try {
      await apiClient.post(ENDPOINTS.notifications.markAllRead);
      await load();
    } catch {
      // Ignore
    }
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          if (!open) load();
        }}
        aria-label="Notifications"
        className="relative p-2 rounded-lg text-ink-secondary hover:bg-gray-100 hover:text-ink-primary transition-colors"
      >
        <Bell className="w-4 h-4" />
        {unread > 0 && (
          <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 bg-white border border-gray-200 rounded-2xl shadow-xl overflow-hidden z-50">
          <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
            <span className="text-sm font-semibold text-ink-primary">Notifications</span>
            {unread > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="inline-flex items-center gap-1 text-xs font-medium text-brand-800 hover:underline"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-80 overflow-y-auto divide-y divide-gray-100">
            {items.length === 0 ? (
              <p className="p-5 text-center text-xs text-ink-muted">No notifications yet.</p>
            ) : (
              items.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => !n.is_read && markRead(n.id)}
                  className={`w-full text-left px-4 py-3 hover:bg-gray-50 transition-colors ${
                    n.is_read ? 'opacity-70' : 'bg-brand-50/40'
                  }`}
                >
                  <p className="text-xs font-semibold text-ink-primary">{n.title}</p>
                  {n.body && <p className="text-xs text-ink-secondary mt-0.5">{n.body}</p>}
                  <p className="text-[10px] text-ink-muted mt-1">{formatDateTime(n.created_at)}</p>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
