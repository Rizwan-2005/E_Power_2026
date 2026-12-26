import { useEffect, useRef, useState } from 'react';
import { getAccessToken } from '../api/client.js';

function buildWsUrl(path) {
  const token = getAccessToken();
  const envBase = import.meta.env.VITE_WS_BASE_URL;
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const base = envBase || `${protocol}//${window.location.host}/ws`;
  const cleanBase = base.replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${cleanBase}${cleanPath}${token ? `?token=${encodeURIComponent(token)}` : ''}`;
}

export default function useWebSocket(path, { enabled = true, onMessage, onReconnect } = {}) {
  const [status, setStatus] = useState('disconnected'); // connected | connecting | reconnecting | disconnected
  const onMessageRef = useRef(onMessage);
  const onReconnectRef = useRef(onReconnect);

  onMessageRef.current = onMessage;
  onReconnectRef.current = onReconnect;

  useEffect(() => {
    if (!enabled || !path || !getAccessToken()) {
      setStatus('disconnected');
      return undefined;
    }

    let ws = null;
    let closedByUser = false;
    let attempt = 0;
    let reconnectTimer = null;
    let pingTimer = null;

    const connect = () => {
      setStatus(attempt > 0 ? 'reconnecting' : 'connecting');
      try {
        ws = new WebSocket(buildWsUrl(path));
      } catch {
        setStatus('disconnected');
        return;
      }

      ws.onopen = () => {
        const wasReconnect = attempt > 0;
        attempt = 0;
        setStatus('connected');
        if (wasReconnect) onReconnectRef.current?.();
        pingTimer = setInterval(() => {
          if (ws?.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 25000);
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type !== 'pong') {
            onMessageRef.current?.(data);
          }
        } catch {
          // Ignore non-JSON frames
        }
      };

      ws.onclose = () => {
        clearInterval(pingTimer);
        if (closedByUser) {
          setStatus('disconnected');
          return;
        }
        attempt += 1;
        setStatus('reconnecting');
        const delay = Math.min(15000, 1000 * 2 ** Math.min(attempt, 4));
        reconnectTimer = setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();

    return () => {
      closedByUser = true;
      clearTimeout(reconnectTimer);
      clearInterval(pingTimer);
      ws?.close();
    };
  }, [path, enabled]);

  return status;
}
