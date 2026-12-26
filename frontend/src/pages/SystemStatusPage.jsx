import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bike,
  CheckCircle2,
  Database,
  ExternalLink,
  RefreshCw,
  Server,
  ShieldCheck,
  ShoppingBag,
  Store,
  XCircle,
  AlertTriangle,
} from 'lucide-react';
import { healthClient } from '../shared/api/client.js';
import { ENDPOINTS } from '../shared/api/endpoints.js';
import { Badge, BrandLogo, Button, Card } from '../shared/components/ui/index.js';
import { ErrorState, LoadingSpinner } from '../shared/components/feedback/index.js';
import { PORTAL_MODULES } from '../portals/index.js';
import { formatDateTime } from '../shared/utils/format.js';

const PORTAL_ICONS = {
  customer: ShoppingBag,
  vendor: Store,
  delivery: Bike,
  admin: ShieldCheck,
};

function statusTone(status) {
  if (status === 'healthy' || status === 'ok') return 'success';
  if (status === 'degraded' || status === 'in_memory_mode' || status === 'unavailable') return 'warning';
  return 'danger';
}

function StatusIcon({ status }) {
  if (status === 'ok' || status === 'healthy') {
    return <CheckCircle2 className="w-5 h-5 text-green-700" strokeWidth={1.75} />;
  }
  if (status === 'unavailable' || status === 'in_memory_mode' || status === 'degraded') {
    return <AlertTriangle className="w-5 h-5 text-amber-600" strokeWidth={1.75} />;
  }
  return <XCircle className="w-5 h-5 text-red-700" strokeWidth={1.75} />;
}

export default function SystemStatusPage() {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const checkHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await healthClient.get(ENDPOINTS.health);
      setHealth(response.data?.data ?? null);
    } catch (err) {
      setHealth(err.response?.data?.data ?? null);
      setError(
        err.response?.data?.message ||
          'Could not connect to the Django backend API. Ensure the server is running.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkHealth();
  }, [checkHealth]);

  const dbCheck = health?.checks?.database;
  const redisCheck = health?.checks?.redis;

  return (
    <div className="min-h-screen bg-surface-canvas flex flex-col">
      <header className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <a href="/" className="inline-flex items-center">
              <BrandLogo size="sm" />
            </a>
            <span className="hidden sm:inline text-xs text-ink-muted font-medium border-l border-gray-200 pl-3">
              System Health &amp; Diagnostics
            </span>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={ENDPOINTS.docs}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center h-9 px-3 rounded-lg text-sm font-medium border border-gray-300 bg-white text-ink-primary hover:bg-gray-50 transition-colors"
            >
              API Docs
              <ExternalLink className="w-3.5 h-3.5 ml-1.5 text-ink-muted" />
            </a>
            <Button variant="primary" size="sm" onClick={checkHealth} loading={loading}>
              <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
              Refresh Status
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 space-y-6">
        <Card className="p-6 sm:p-8 bg-brand-800 border-brand-900 text-white overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="max-w-2xl">
              <Badge tone="success" className="bg-white/15 text-green-50 mb-3">
                Foundation Ready
              </Badge>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                localEpower Platform Workspace
              </h1>
              <p className="text-sm sm:text-base text-green-100 mt-2">
                React + Vite + Tailwind frontend connected to the Django REST Framework backend.
                Live system checks below verify database and Redis connectivity in real time.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Activity className="w-10 h-10 text-green-200" strokeWidth={1.5} />
            </div>
          </div>
        </Card>

        <section aria-labelledby="health-heading" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 id="health-heading" className="text-lg font-semibold text-ink-primary">
              Live Infrastructure Health
            </h2>
            {health?.timestamp && (
              <span className="text-xs text-ink-muted">
                Last checked: {formatDateTime(health.timestamp)}
              </span>
            )}
          </div>

          <Card className="p-6">
            {loading ? (
              <LoadingSpinner label="Checking backend API, database, and Redis..." />
            ) : error && !health ? (
              <ErrorState
                title="Backend API Unreachable"
                message={error}
                onRetry={checkHealth}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl border border-gray-200 bg-surface-canvas flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
                      <Server className="w-4 h-4 text-brand-800" />
                      Django API
                    </div>
                    <p className="text-xs text-ink-secondary mt-1">
                      {health?.service} · v{health?.version}
                    </p>
                    <Badge tone={statusTone(health?.status)} className="mt-3 capitalize">
                      {health?.status || 'unknown'}
                    </Badge>
                  </div>
                  <StatusIcon status={health?.status} />
                </div>

                <div className="p-4 rounded-xl border border-gray-200 bg-surface-canvas flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
                      <Database className="w-4 h-4 text-brand-800" />
                      Database
                    </div>
                    <p className="text-xs text-ink-secondary mt-1 uppercase">
                      {dbCheck?.engine || 'mysql'}
                    </p>
                    <Badge tone={statusTone(dbCheck?.status)} className="mt-3 capitalize">
                      {dbCheck?.status || 'unknown'}
                    </Badge>
                  </div>
                  <StatusIcon status={dbCheck?.status} />
                </div>

                <div className="p-4 rounded-xl border border-gray-200 bg-surface-canvas flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
                      <Activity className="w-4 h-4 text-brand-800" />
                      Redis Cache / Broker
                    </div>
                    <p className="text-xs text-ink-secondary mt-1">
                      Channels &amp; Celery layer
                    </p>
                    <Badge tone={statusTone(redisCheck?.status)} className="mt-3">
                      {redisCheck?.status?.replaceAll('_', ' ') || 'unknown'}
                    </Badge>
                  </div>
                  <StatusIcon status={redisCheck?.status} />
                </div>
              </div>
            )}
          </Card>
        </section>

        <section aria-labelledby="portals-heading" className="space-y-4">
          <h2 id="portals-heading" className="text-lg font-semibold text-ink-primary">
            Planned Role Portals
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {PORTAL_MODULES.map((portal) => {
              const Icon = PORTAL_ICONS[portal.key] || Store;
              return (
                <Card key={portal.key} className="p-5 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-800 flex items-center justify-center">
                        <Icon className="w-5 h-5" strokeWidth={1.75} />
                      </div>
                      <Badge tone="neutral">{portal.phase}</Badge>
                    </div>
                    <h3 className="text-[15px] font-semibold text-ink-primary">{portal.name}</h3>
                    <p className="text-sm text-ink-secondary mt-1">{portal.description}</p>
                  </div>
                </Card>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-gray-200 bg-white py-4">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between text-xs text-ink-muted gap-2">
          <span>localEpower Multi-Vendor Marketplace</span>
          <span>Forest Green · Dark Navy · Ivory · Inter</span>
        </div>
      </footer>
    </div>
  );
}
