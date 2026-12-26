import { useCallback, useEffect, useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { apiClient } from '../../shared/api/client.js';
import { ENDPOINTS } from '../../shared/api/endpoints.js';
import { Badge, Button, Card, ConfirmDialog } from '../../shared/components/ui/index.js';
import { orderStatusTone } from '../../shared/components/commerce/OrderTimeline.jsx';
import { EmptyState, ErrorState, LoadingSpinner, useToast } from '../../shared/components/feedback/index.js';
import { formatCurrency, formatDateTime } from '../../shared/utils/format.js';

export default function VendorOrdersPanel() {
  const { showToast } = useToast();
  const [orders, setOrders] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [rejectTarget, setRejectTarget] = useState(null);
  const [busyId, setBusyId] = useState('');

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = statusFilter ? `?status=${statusFilter}` : '';
      const res = await apiClient.get(`${ENDPOINTS.vendor.orders}${qs}`);
      setOrders(res.data?.data?.items ?? []);
    } catch (err) {
      setError(err.message || 'Unable to load incoming orders.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const act = async (orderId, url, payload = {}, msg = 'Order updated.') => {
    setBusyId(orderId);
    try {
      await apiClient.post(url, payload);
      showToast({ message: msg, tone: 'success' });
      setRejectTarget(null);
      await loadOrders();
    } catch (err) {
      showToast({ message: err.message || 'Action failed.', tone: 'error' });
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {[
          { key: '', label: 'All' },
          { key: 'PLACED', label: 'New' },
          { key: 'ACCEPTED', label: 'Accepted' },
          { key: 'PACKED', label: 'Packed' },
          { key: 'DELIVERED', label: 'Delivered' },
        ].map((f) => (
          <Button
            key={f.key}
            size="sm"
            variant={statusFilter === f.key ? 'primary' : 'outline'}
            onClick={() => setStatusFilter(f.key)}
          >
            {f.label}
          </Button>
        ))}
      </div>

      <Card className="p-4 sm:p-5">
        {loading ? (
          <LoadingSpinner label="Loading orders..." />
        ) : error ? (
          <ErrorState message={error} onRetry={loadOrders} />
        ) : orders.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="No orders in this queue"
            description="Paid and COD orders placed by customers will appear here."
          />
        ) : (
          <div className="divide-y divide-gray-100">
            {orders.map((order) => (
              <div key={order.id} className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-semibold text-sm text-ink-primary">{order.order_number}</span>
                    <Badge tone={orderStatusTone(order.status)}>{order.status.replaceAll('_', ' ')}</Badge>
                    <Badge tone="neutral">{order.payment_method}</Badge>
                  </div>
                  <p className="text-sm text-ink-secondary">
                    {order.customer_name} · {order.items?.length || 0} item(s) ·{' '}
                    <strong className="tabular-nums">{formatCurrency(order.total_amount)}</strong>
                  </p>
                  <p className="text-xs text-ink-muted">{formatDateTime(order.created_at)}</p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {order.status === 'PLACED' && (
                    <>
                      <Button
                        size="sm"
                        loading={busyId === order.id}
                        onClick={() => act(order.id, ENDPOINTS.vendor.orderAccept(order.id), {}, 'Order accepted.')}
                      >
                        Accept
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busyId === order.id}
                        onClick={() => setRejectTarget(order)}
                      >
                        Reject
                      </Button>
                    </>
                  )}
                  {order.status === 'ACCEPTED' && (
                    <Button
                      size="sm"
                      loading={busyId === order.id}
                      onClick={() => act(order.id, ENDPOINTS.vendor.orderPack(order.id), {}, 'Order marked packed.')}
                    >
                      Mark Packed
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        onConfirm={(reason) =>
          act(rejectTarget.id, ENDPOINTS.vendor.orderReject(rejectTarget.id), { reason }, 'Order rejected.')
        }
        title={`Reject ${rejectTarget?.order_number}?`}
        description="Stock will be restored immediately and the customer will be notified."
        confirmLabel="Reject Order"
        requireReason
        loading={Boolean(busyId)}
      />
    </div>
  );
}
