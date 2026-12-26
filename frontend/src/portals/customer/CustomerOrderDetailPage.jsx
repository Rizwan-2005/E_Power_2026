import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, MapPin, Radio, Route } from 'lucide-react';
import CustomerLayout from './CustomerLayout.jsx';
import { apiClient } from '../../shared/api/client.js';
import { ENDPOINTS } from '../../shared/api/endpoints.js';
import useWebSocket from '../../shared/hooks/useWebSocket.js';
import { Badge, Button, Card, ConfirmDialog } from '../../shared/components/ui/index.js';
import OrderTimeline, { orderStatusTone } from '../../shared/components/commerce/OrderTimeline.jsx';
import { DeliveryMap, RouteDisplay, osmDirectionsUrl } from '../../shared/components/maps/index.js';
import { ErrorState, LoadingSpinner, useToast } from '../../shared/components/feedback/index.js';
import { formatCurrency, formatDateTime } from '../../shared/utils/format.js';

export default function CustomerOrderDetailPage() {
  const { id } = useParams();
  const { showToast } = useToast();
  const [order, setOrder] = useState(null);
  const [lastLocation, setLastLocation] = useState(null);
  const [route, setRoute] = useState(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const loadOrder = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get(ENDPOINTS.orders.detail(id));
      setOrder(res.data?.data?.order ?? null);
    } catch (err) {
      setError(err.message || 'Unable to load order.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  const wsStatus = useWebSocket(`/orders/${id}/`, {
    enabled: Boolean(order && !['DELIVERED', 'CANCELLED', 'REJECTED', 'RETURNED'].includes(order.status)),
    onMessage: (msg) => {
      if (msg.type === 'order_status_updated') {
        showToast({
          message: `Order updated: ${msg.status?.replaceAll('_', ' ')}`,
          tone: 'info',
        });
        loadOrder();
      } else if (msg.type === 'delivery_location_updated') {
        setLastLocation({
          latitude: msg.latitude,
          longitude: msg.longitude,
          recorded_at: msg.recorded_at,
        });
      }
    },
    onReconnect: () => loadOrder(),
  });

  const loadRoute = useCallback(async () => {
    setRouteLoading(true);
    setRouteError('');
    try {
      const res = await apiClient.get(ENDPOINTS.location.orderRoute(id));
      setRoute(res.data?.data?.route ?? null);
    } catch (err) {
      setRouteError(err.message || 'Route unavailable right now.');
    } finally {
      setRouteLoading(false);
    }
  }, [id]);

  const handleCancel = async (reason) => {
    setCancelling(true);
    try {
      const res = await apiClient.post(ENDPOINTS.orders.cancel(id), { reason });
      setOrder(res.data.data.order);
      setCancelOpen(false);
      showToast({ message: 'Order cancelled and stock restored.', tone: 'success' });
    } catch (err) {
      showToast({ message: err.message || 'Could not cancel order.', tone: 'error' });
    } finally {
      setCancelling(false);
    }
  };

  const addr = order?.delivery_address_snapshot || {};

  return (
    <CustomerLayout>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <Link to="/orders" className="inline-flex items-center text-sm font-medium text-ink-secondary hover:text-brand-800">
          <ArrowLeft className="w-4 h-4 mr-1.5" />
          Back to orders
        </Link>

        {loading ? (
          <LoadingSpinner label="Loading order details..." />
        ) : error || !order ? (
          <Card className="p-6"><ErrorState message={error || 'Order not found.'} onRetry={loadOrder} /></Card>
        ) : (
          <>
            <Card className="p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h1 className="text-xl font-bold font-mono text-ink-primary">{order.order_number}</h1>
                    <Badge tone={orderStatusTone(order.status)}>{order.status.replaceAll('_', ' ')}</Badge>
                    <Badge tone="neutral">{order.payment_method} · {order.payment_status}</Badge>
                    <Badge tone={wsStatus === 'connected' ? 'success' : wsStatus === 'reconnecting' ? 'warning' : 'neutral'}>
                      <Radio className="w-3 h-3" />
                      {wsStatus === 'connected' ? 'Live' : wsStatus === 'reconnecting' ? 'Reconnecting' : 'Offline'}
                    </Badge>
                  </div>
                  <p className="text-sm text-ink-secondary mt-1">Store: {order.store_name}</p>
                </div>
                {order.status === 'PLACED' && (
                  <Button variant="danger" size="sm" onClick={() => setCancelOpen(true)}>
                    Cancel Order
                  </Button>
                )}
              </div>

              <OrderTimeline status={order.status} history={order.status_history || []} />

              {lastLocation && (
                <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Last reported rider location: <strong>{lastLocation.latitude}, {lastLocation.longitude}</strong>
                    {' '}· Updated {formatDateTime(lastLocation.recorded_at)}
                  </span>
                  <a
                    href={osmDirectionsUrl(lastLocation.latitude, lastLocation.longitude)}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold underline"
                  >
                    Open in OpenStreetMap
                  </a>
                </div>
              )}

              {(route || lastLocation || (addr.latitude && addr.longitude)) && (
                <div className="space-y-3 pt-2 border-t border-gray-100">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-ink-primary flex items-center gap-1.5">
                      <Route className="w-4 h-4 text-brand-800" />
                      Delivery Map &amp; Route
                    </h2>
                    {!route && addr.latitude && addr.longitude && (
                      <Button size="sm" variant="outline" loading={routeLoading} onClick={loadRoute}>
                        Show Route
                      </Button>
                    )}
                  </div>
                  <RouteDisplay route={route} loading={routeLoading} error={routeError} onRetry={loadRoute} />
                  <DeliveryMap
                    storePoint={route ? { lat: route.origin.lat, lon: route.origin.lon, label: order.store_name } : null}
                    customerPoint={
                      addr.latitude && addr.longitude
                        ? { lat: addr.latitude, lon: addr.longitude, label: addr.label || 'Delivery Address' }
                        : null
                    }
                    riderPoint={
                      lastLocation
                        ? {
                            lat: lastLocation.latitude,
                            lon: lastLocation.longitude,
                            recorded_at: formatDateTime(lastLocation.recorded_at),
                          }
                        : null
                    }
                    route={route}
                    heightClass="h-64"
                  />
                </div>
              )}
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <Card className="md:col-span-2 p-6 space-y-4">
                <h2 className="text-base font-semibold text-ink-primary">Items Ordered</h2>
                <div className="divide-y divide-gray-100">
                  {(order.items || []).map((item) => (
                    <div key={item.id} className="py-3 flex justify-between gap-4 text-sm">
                      <div>
                        <p className="font-semibold text-ink-primary">{item.product_name_snapshot}</p>
                        <p className="text-xs text-ink-muted">
                          {item.unit_snapshot} · {item.quantity} × {formatCurrency(item.unit_price_snapshot)}
                        </p>
                      </div>
                      <span className="font-semibold tabular-nums">{formatCurrency(item.line_total)}</span>
                    </div>
                  ))}
                </div>
                <div className="border-t border-gray-200 pt-3 space-y-1.5 text-sm">
                  <div className="flex justify-between"><span className="text-ink-secondary">Subtotal</span><span className="tabular-nums">{formatCurrency(order.subtotal)}</span></div>
                  {Number(order.discount_amount) > 0 && (
                    <div className="flex justify-between text-green-700"><span>Discount ({order.coupon_code_snapshot})</span><span className="tabular-nums">-{formatCurrency(order.discount_amount)}</span></div>
                  )}
                  <div className="flex justify-between"><span className="text-ink-secondary">Tax</span><span className="tabular-nums">{formatCurrency(order.tax_amount)}</span></div>
                  <div className="flex justify-between"><span className="text-ink-secondary">Delivery Fee</span><span className="tabular-nums">{formatCurrency(order.delivery_fee)}</span></div>
                  <div className="flex justify-between font-bold text-base pt-2 border-t border-gray-100"><span>Total</span><span className="tabular-nums">{formatCurrency(order.total_amount)}</span></div>
                </div>
              </Card>

              <Card className="p-6 space-y-2 h-fit">
                <h2 className="text-base font-semibold text-ink-primary flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-brand-800" />
                  Delivery Address
                </h2>
                <p className="text-sm font-medium text-ink-primary">{addr.recipient_name}</p>
                <p className="text-xs text-ink-secondary">{addr.phone}</p>
                <p className="text-sm text-ink-secondary">
                  {addr.line1}
                  {addr.line2 ? `, ${addr.line2}` : ''}, {addr.city}, {addr.state} {addr.postal_code}
                </p>
              </Card>
            </div>
          </>
        )}
      </div>

      <ConfirmDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        onConfirm={handleCancel}
        title="Cancel this order?"
        description="Your order has not been accepted yet. Cancelling will restore inventory."
        confirmLabel="Cancel Order"
        requireReason
        reasonLabel="Cancellation reason"
        loading={cancelling}
      />
    </CustomerLayout>
  );
}
