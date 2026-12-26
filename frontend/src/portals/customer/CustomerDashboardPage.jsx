import { useEffect, useState } from 'react';
import { ShoppingBag, ShieldCheck } from 'lucide-react';
import PortalHeader from '../shared/PortalHeader.jsx';
import { Card } from '../../shared/components/ui/index.js';
import { ErrorState, LoadingSpinner } from '../../shared/components/feedback/index.js';
import { apiClient } from '../../shared/api/client.js';
import { ENDPOINTS } from '../../shared/api/endpoints.js';
import { useAuth } from '../../app/AuthContext.jsx';

export default function CustomerDashboardPage() {
  const { user } = useAuth();
  const [probe, setProbe] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadProbe = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get(ENDPOINTS.auth.portalCustomer);
      setProbe(res.data?.data ?? null);
    } catch (err) {
      setError(err.message || 'Unable to verify customer access.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProbe();
  }, []);

  return (
    <div className="min-h-screen bg-surface-canvas">
      <PortalHeader portalLabel="Customer" />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <Card className="p-6 sm:p-8 bg-brand-800 border-brand-900 text-white">
          <div className="flex items-center gap-3 mb-2">
            <ShoppingBag className="w-6 h-6 text-green-200" />
            <h1 className="text-2xl font-bold tracking-tight">Welcome, {user?.full_name}</h1>
          </div>
          <p className="text-sm text-green-100 max-w-2xl">
            Your localEpower customer account is active and verified via backend RBAC. Browse
            neighborhood stores, manage your cart, and track live deliveries anytime.
          </p>
        </Card>
        <Card className="p-6">
          {loading ? (
            <LoadingSpinner label="Verifying customer permissions..." />
          ) : error ? (
            <ErrorState message={error} onRetry={loadProbe} />
          ) : (
            <div className="flex items-center gap-3 text-sm text-ink-primary">
              <ShieldCheck className="w-5 h-5 text-brand-800" />
              <span>
                Backend RBAC check passed for role <strong>{probe?.role}</strong> on portal{' '}
                <strong>{probe?.portal}</strong>.
              </span>
            </div>
          )}
        </Card>
      </main>
    </div>
  );
}
