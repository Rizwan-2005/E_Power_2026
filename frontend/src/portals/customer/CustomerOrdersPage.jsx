import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, PackageCheck } from 'lucide-react';
import CustomerLayout from './CustomerLayout.jsx';
import { apiClient } from '../../shared/api/client.js';
import { ENDPOINTS } from '../../shared/api/endpoints.js';
import { Badge, Card } from '../../shared/components/ui/index.js';
import { orderStatusTone } from '../../shared/components/commerce/OrderTimeline.jsx';
import { EmptyState, ErrorState, LoadingSpinner } from '../../shared/components/feedback/index.js';
import { formatCurrency, formatDateTime } from '../../shared/utils/format.js';

export default function CustomerOrdersPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get(ENDPOINTS.orders.list);
      setOrders(res.data?.data?.items ?? []);
    } catch (err) {
      setError(err.message || 'Unable to load orders.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  return (
    <CustomerLayout>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <h1 className="text-2xl font-bold text-ink-primary">My Orders</h1>

        {loading ? (
          <LoadingSpinner label="Loading order history..." />
        ) : error ? (
          <Card className="p-6"><ErrorState message={error} onRetry={loadOrders} /></Card>
        ) : orders.length === 0 ? (
          <Card className="p-8">
            <EmptyState
              icon={PackageCheck}
              title="No orders yet"
              description="Once you place an order, track its progress and receipts here."
            />
          </Card>
        ) : (
          <div className="space-y-3">
            {orders.map((order) => (
              <Link key={order.id} to={`/orders/${order.id}`} className="block group">
                <Card className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-brand-200 hover:shadow-md transition-all">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="font-mono font-semibold text-sm text-ink-primary">
                        {order.order_number}
                      </span>
                      <Badge tone={orderStatusTone(order.status)}>
                        {order.status.replaceAll('_', ' ')}
                      </Badge>
                    </div>
                    <p className="text-sm text-ink-secondary">
                      {order.store_name} · {order.items?.length || 0} item(s)
                    </p>
                    <p className="text-xs text-ink-muted">{formatDateTime(order.created_at)}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="font-bold text-ink-primary tabular-nums">
                        {formatCurrency(order.total_amount)}
                      </p>
                      <p className="text-xs text-ink-muted">{order.payment_method}</p>
                    </div>
                    <ChevronRight className="w-5 h-5 text-ink-muted group-hover:text-brand-800" />
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </CustomerLayout>
  );
}
