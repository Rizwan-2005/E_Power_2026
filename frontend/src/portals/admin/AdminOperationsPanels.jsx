import { useCallback, useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Plus, Trash2, Truck } from 'lucide-react';
import { apiClient } from '../../shared/api/client.js';
import { ENDPOINTS } from '../../shared/api/endpoints.js';
import {
  Badge,
  Button,
  Card,
  Input,
  Modal,
  Select,
} from '../../shared/components/ui/index.js';
import FormField from '../../shared/components/forms/FormField.jsx';
import { orderStatusTone } from '../../shared/components/commerce/OrderTimeline.jsx';
import {
  EmptyState,
  ErrorState,
  LoadingSpinner,
  useToast,
} from '../../shared/components/feedback/index.js';
import { formatCurrency, formatDateTime } from '../../shared/utils/format.js';

export function AdminAnalyticsPanel() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get(ENDPOINTS.admin.analyticsOverview);
      setData(res.data?.data ?? null);
    } catch (err) {
      setError(err.message || 'Unable to load analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <LoadingSpinner label="Computing real-time analytics..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const k = data?.kpis || {};
  const revenueSeries = data?.revenue_series || [];
  const statusSeries = data?.orders_by_status || [];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5">
          <p className="text-xs font-medium text-ink-muted">Gross Merchandise Value</p>
          <p className="text-2xl font-bold text-ink-primary mt-1 tabular-nums">
            {formatCurrency(k.gmv || 0)}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-ink-muted">Platform Commission</p>
          <p className="text-2xl font-bold text-brand-800 mt-1 tabular-nums">
            {formatCurrency(k.commission_revenue || 0)}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-ink-muted">Total / Delivered Orders</p>
          <p className="text-2xl font-bold text-ink-primary mt-1 tabular-nums">
            {k.total_orders ?? 0} / {k.delivered_orders ?? 0}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-ink-muted">Pending Approvals</p>
          <p className="text-2xl font-bold text-amber-700 mt-1 tabular-nums">
            {(k.pending_vendors ?? 0) + (k.pending_riders ?? 0)}
          </p>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5 space-y-4">
          <h3 className="text-sm font-semibold text-ink-primary">Revenue Trend (Last 30 Days)</h3>
          {revenueSeries.length === 0 ? (
            <EmptyState title="No order revenue yet" description="Real order revenue will chart here as orders are placed." />
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={revenueSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="revenue" stroke="#0F5132" fill="#DCFCE7" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="p-5 space-y-4">
          <h3 className="text-sm font-semibold text-ink-primary">Orders by Status</h3>
          {statusSeries.length === 0 ? (
            <EmptyState title="No orders yet" description="Status distribution updates from live database records." />
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={statusSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="status" tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#0F5132" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

export function AdminOrdersPanel() {
  const { showToast } = useToast();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get(ENDPOINTS.admin.orders);
      setOrders(res.data?.data?.items ?? []);
    } catch (err) {
      setError(err.message || 'Unable to load orders.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const assignNearest = async (orderId) => {
    setBusyId(orderId);
    try {
      await apiClient.post(ENDPOINTS.admin.orderAssignPartner(orderId), {});
      showToast({ message: 'Nearest available rider assigned.', tone: 'success' });
      await load();
    } catch (err) {
      showToast({ message: err.message || 'Could not assign rider.', tone: 'error' });
    } finally {
      setBusyId('');
    }
  };

  if (loading) return <LoadingSpinner label="Loading platform orders..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (orders.length === 0) return <EmptyState title="No orders yet" description="Orders across all stores will appear here." />;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm text-left">
        <thead className="text-xs uppercase text-ink-muted border-b border-gray-200">
          <tr>
            <th className="py-3 pr-4">Order</th>
            <th className="py-3 pr-4">Store</th>
            <th className="py-3 pr-4">Customer</th>
            <th className="py-3 pr-4">Total</th>
            <th className="py-3 pr-4">Status</th>
            <th className="py-3 text-right">Dispatch</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {orders.map((o) => (
            <tr key={o.id} className="hover:bg-gray-50">
              <td className="py-3 pr-4 font-mono font-semibold">{o.order_number}</td>
              <td className="py-3 pr-4">{o.store_name}</td>
              <td className="py-3 pr-4 text-xs text-ink-secondary">{o.customer_email}</td>
              <td className="py-3 pr-4 tabular-nums font-semibold">{formatCurrency(o.total_amount)}</td>
              <td className="py-3 pr-4"><Badge tone={orderStatusTone(o.status)}>{o.status}</Badge></td>
              <td className="py-3 text-right">
                {o.status === 'PACKED' && (
                  <Button size="sm" loading={busyId === o.id} onClick={() => assignNearest(o.id)}>
                    <Truck className="w-3.5 h-3.5 mr-1" />
                    Assign Rider
                  </Button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function AdminPaymentsPanel() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get(ENDPOINTS.admin.payments);
      setItems(res.data?.data?.items ?? []);
    } catch (err) {
      setError(err.message || 'Unable to load payments.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) return <LoadingSpinner label="Loading payments..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (items.length === 0) return <EmptyState title="No payment records yet" description="COD and Razorpay transactions will appear here." />;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm text-left">
        <thead className="text-xs uppercase text-ink-muted border-b border-gray-200">
          <tr>
            <th className="py-3 pr-4">Order</th>
            <th className="py-3 pr-4">Method</th>
            <th className="py-3 pr-4">Amount</th>
            <th className="py-3 pr-4">Status</th>
            <th className="py-3 pr-4">Gateway ID</th>
            <th className="py-3">Date</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {items.map((p) => (
            <tr key={p.id} className="hover:bg-gray-50">
              <td className="py-3 pr-4 font-mono font-semibold">{p.order_number}</td>
              <td className="py-3 pr-4">{p.method}</td>
              <td className="py-3 pr-4 tabular-nums font-semibold">{formatCurrency(p.amount)}</td>
              <td className="py-3 pr-4">
                <Badge tone={p.status === 'CAPTURED' ? 'success' : p.status === 'FAILED' ? 'danger' : 'warning'}>
                  {p.status}
                </Badge>
              </td>
              <td className="py-3 pr-4 text-xs font-mono text-ink-muted">{p.gateway_payment_id || p.gateway_order_id || '—'}</td>
              <td className="py-3 text-xs text-ink-muted">{formatDateTime(p.created_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function AdminCouponsPanel() {
  const { showToast } = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ code: '', title: '', discount_type: 'PERCENT', discount_value: '10', min_order_amount: '0' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get(ENDPOINTS.admin.coupons);
      setItems(res.data?.data?.items ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await apiClient.post(ENDPOINTS.admin.coupons, form);
      showToast({ message: 'Coupon created.', tone: 'success' });
      setModalOpen(false);
      setForm({ code: '', title: '', discount_type: 'PERCENT', discount_value: '10', min_order_amount: '0' });
      await load();
    } catch (err) {
      showToast({ message: err.message || 'Could not create coupon.', tone: 'error' });
    }
  };

  const handleDelete = async (id) => {
    try {
      await apiClient.delete(ENDPOINTS.admin.couponDetail(id));
      showToast({ message: 'Coupon deleted.', tone: 'success' });
      await load();
    } catch (err) {
      showToast({ message: err.message || 'Could not delete coupon.', tone: 'error' });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button size="sm" onClick={() => setModalOpen(true)}>
          <Plus className="w-4 h-4 mr-1" />
          Add Coupon
        </Button>
      </div>
      {loading ? (
        <LoadingSpinner label="Loading coupons..." />
      ) : items.length === 0 ? (
        <EmptyState title="No coupons configured" description="Create percentage or flat discount coupons." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-ink-muted border-b border-gray-200">
              <tr>
                <th className="py-3 pr-4">Code</th>
                <th className="py-3 pr-4">Discount</th>
                <th className="py-3 pr-4">Min Order</th>
                <th className="py-3 pr-4">Uses</th>
                <th className="py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {items.map((c) => (
                <tr key={c.id} className="hover:bg-gray-50">
                  <td className="py-3 pr-4 font-mono font-bold text-brand-800">{c.code}</td>
                  <td className="py-3 pr-4">{c.discount_type === 'PERCENT' ? `${c.discount_value}%` : formatCurrency(c.discount_value)}</td>
                  <td className="py-3 pr-4 tabular-nums">{formatCurrency(c.min_order_amount)}</td>
                  <td className="py-3 pr-4 tabular-nums">{c.used_count}</td>
                  <td className="py-3 text-right">
                    <Button size="sm" variant="ghost" className="text-red-700" onClick={() => handleDelete(c.id)}>
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Coupon">
        <form onSubmit={handleCreate} className="space-y-3">
          <FormField id="cp-code" label="Code" required>
            <Input id="cp-code" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} required />
          </FormField>
          <FormField id="cp-title" label="Title" required>
            <Input id="cp-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField id="cp-type" label="Type">
              <Select id="cp-type" value={form.discount_type} onChange={(e) => setForm({ ...form, discount_type: e.target.value })}>
                <option value="PERCENT">Percent</option>
                <option value="FLAT">Flat ₹</option>
              </Select>
            </FormField>
            <FormField id="cp-val" label="Value" required>
              <Input id="cp-val" type="number" step="0.01" value={form.discount_value} onChange={(e) => setForm({ ...form, discount_value: e.target.value })} required />
            </FormField>
          </div>
          <FormField id="cp-min" label="Min Order (₹)">
            <Input id="cp-min" type="number" step="0.01" value={form.min_order_amount} onChange={(e) => setForm({ ...form, min_order_amount: e.target.value })} />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm">Create Coupon</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function AdminCommissionsPanel() {
  const { showToast } = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get(ENDPOINTS.admin.commissions);
      setItems(res.data?.data?.items ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const settle = async (id) => {
    try {
      await apiClient.post(ENDPOINTS.admin.commissionSettle(id), {});
      showToast({ message: 'Commission settled.', tone: 'success' });
      await load();
    } catch (err) {
      showToast({ message: err.message || 'Could not settle.', tone: 'error' });
    }
  };

  if (loading) return <LoadingSpinner label="Loading commissions..." />;
  if (items.length === 0) return <EmptyState title="No commissions yet" description="Commissions accrue automatically when orders are delivered." />;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm text-left">
        <thead className="text-xs uppercase text-ink-muted border-b border-gray-200">
          <tr>
            <th className="py-3 pr-4">Order</th>
            <th className="py-3 pr-4">Store</th>
            <th className="py-3 pr-4">Gross</th>
            <th className="py-3 pr-4">Fee</th>
            <th className="py-3 pr-4">Net Vendor</th>
            <th className="py-3 pr-4">Status</th>
            <th className="py-3 text-right">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {items.map((c) => (
            <tr key={c.id} className="hover:bg-gray-50">
              <td className="py-3 pr-4 font-mono font-semibold">{c.order_number}</td>
              <td className="py-3 pr-4">{c.store_name}</td>
              <td className="py-3 pr-4 tabular-nums">{formatCurrency(c.gross_amount)}</td>
              <td className="py-3 pr-4 tabular-nums text-brand-800">{formatCurrency(c.commission_amount)}</td>
              <td className="py-3 pr-4 tabular-nums font-semibold">{formatCurrency(c.net_vendor_amount)}</td>
              <td className="py-3 pr-4"><Badge tone={c.status === 'SETTLED' ? 'success' : c.status === 'REVERSED' ? 'danger' : 'warning'}>{c.status}</Badge></td>
              <td className="py-3 text-right">
                {c.status === 'ACCRUED' && (
                  <Button size="sm" onClick={() => settle(c.id)}>Settle</Button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function AdminSettingsPanel() {
  const { showToast } = useToast();
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const res = await apiClient.get(ENDPOINTS.admin.settings);
      setForm(res.data?.data?.settings ?? null);
    })();
  }, []);

  if (!form) return <LoadingSpinner label="Loading platform settings..." />;

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiClient.patch(ENDPOINTS.admin.settings, form);
      setForm(res.data.data.settings);
      showToast({ message: 'Platform settings saved.', tone: 'success' });
    } catch (err) {
      showToast({ message: err.message || 'Could not save settings.', tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="max-w-xl space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField id="s-comm" label="Default commission (%)">
          <Input id="s-comm" type="number" step="0.1" value={form.default_commission_pct} onChange={(e) => setForm({ ...form, default_commission_pct: e.target.value })} />
        </FormField>
        <FormField id="s-base" label="Base delivery fee (₹)">
          <Input id="s-base" type="number" step="1" value={form.base_delivery_fee} onChange={(e) => setForm({ ...form, base_delivery_fee: e.target.value })} />
        </FormField>
        <FormField id="s-km" label="Per-km fee (₹)">
          <Input id="s-km" type="number" step="0.5" value={form.per_km_delivery_fee} onChange={(e) => setForm({ ...form, per_km_delivery_fee: e.target.value })} />
        </FormField>
        <FormField id="s-free" label="Free delivery threshold (₹)">
          <Input id="s-free" type="number" step="1" value={form.free_delivery_threshold} onChange={(e) => setForm({ ...form, free_delivery_threshold: e.target.value })} />
        </FormField>
        <FormField id="s-ttl" label="Payment reservation TTL (min)">
          <Input id="s-ttl" type="number" value={form.payment_reservation_ttl_minutes} onChange={(e) => setForm({ ...form, payment_reservation_ttl_minutes: Number(e.target.value) })} />
        </FormField>
      </div>
      <div className="flex justify-end">
        <Button type="submit" loading={saving}>Save Settings</Button>
      </div>
    </form>
  );
}
