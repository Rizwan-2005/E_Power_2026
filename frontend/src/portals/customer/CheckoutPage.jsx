import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, CreditCard, MapPin, ShieldCheck, Tag, Wallet } from 'lucide-react';
import CustomerLayout from './CustomerLayout.jsx';
import { useCart } from '../../app/CartContext.jsx';
import { useAuth } from '../../app/AuthContext.jsx';
import { apiClient } from '../../shared/api/client.js';
import { ENDPOINTS } from '../../shared/api/endpoints.js';
import { Badge, Button, Card, Input, Textarea } from '../../shared/components/ui/index.js';
import { EmptyState, InlineAlert, LoadingSpinner, useToast } from '../../shared/components/feedback/index.js';
import { formatCurrency } from '../../shared/utils/format.js';
import { cn } from '../../shared/utils/cn.js';

function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function CheckoutPage() {
  const { cart, refreshCart } = useCart();
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [addresses, setAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('COD');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [notes, setNotes] = useState('');
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState(null);

  const fetchPreview = useCallback(async (addrId, code = '') => {
    try {
      const res = await apiClient.post(ENDPOINTS.orders.preview, {
        coupon_code: code,
        address_id: addrId || null,
      });
      setSummary(res.data?.data ?? null);
      setAppliedCoupon(res.data?.data?.coupon_code || '');
      return true;
    } catch (err) {
      if (code) {
        showToast({ message: err.errors?.coupon_code?.[0] || err.message, tone: 'error' });
      }
      return false;
    }
  }, [showToast]);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const res = await apiClient.get(ENDPOINTS.addresses.list);
        const list = res.data?.data?.items ?? [];
        if (!active) return;
        setAddresses(list);
        const defaultAddr = list.find((a) => a.is_default) || list[0];
        if (defaultAddr) {
          setSelectedAddressId(defaultAddr.id);
          await fetchPreview(defaultAddr.id, '');
        }
      } catch (err) {
        if (active) setError(err.message || 'Unable to load checkout details.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [fetchPreview]);

  const handleApplyCoupon = async () => {
    if (!couponInput.trim()) return;
    const ok = await fetchPreview(selectedAddressId, couponInput.trim());
    if (ok) showToast({ message: 'Coupon applied.', tone: 'success' });
  };

  const handlePlaceOrder = async () => {
    if (!selectedAddressId) {
      setError('Please select a delivery address.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const idempotencyKey = `${user?.id || 'u'}-${Date.now()}`;
      const coRes = await apiClient.post(ENDPOINTS.orders.checkout, {
        address_id: selectedAddressId,
        payment_method: paymentMethod,
        coupon_code: appliedCoupon,
        customer_notes: notes,
        idempotency_key: idempotencyKey,
      });
      const order = coRes.data.data.order;

      if (paymentMethod === 'COD') {
        setConfirmedOrder(order);
        await refreshCart();
        showToast({ message: 'Order placed successfully!', tone: 'success' });
        return;
      }

      // Razorpay online flow
      const rpRes = await apiClient.post(ENDPOINTS.payments.razorpayCreate, {
        order_id: order.id,
      });
      const rpData = rpRes.data.data;
      const loaded = await loadRazorpayScript();
      if (!loaded) {
        await apiClient.post(ENDPOINTS.payments.cancel(order.id), {
          reason: 'Could not load Razorpay checkout SDK.',
        });
        setError('Unable to load Razorpay Checkout. Reserved stock has been released.');
        return;
      }

      const rzp = new window.Razorpay({
        key: rpData.key_id,
        amount: rpData.amount,
        currency: rpData.currency,
        name: 'localEpower',
        description: `Order ${rpData.order_number}`,
        order_id: rpData.razorpay_order_id,
        prefill: {
          name: user?.full_name || '',
          email: user?.email || '',
          contact: user?.phone || '',
        },
        handler: async (resp) => {
          try {
            const verifyRes = await apiClient.post(ENDPOINTS.payments.razorpayVerify, {
              order_id: order.id,
              razorpay_order_id: resp.razorpay_order_id,
              razorpay_payment_id: resp.razorpay_payment_id,
              razorpay_signature: resp.razorpay_signature,
            });
            setConfirmedOrder(verifyRes.data.data.order);
            await refreshCart();
            showToast({ message: 'Payment verified and order placed!', tone: 'success' });
          } catch (vErr) {
            setError(vErr.message || 'Payment verification failed on server.');
          }
        },
        modal: {
          ondismiss: async () => {
            await apiClient.post(ENDPOINTS.payments.cancel(order.id), {
              reason: 'Payment modal closed by customer.',
            });
            setError('Payment was cancelled. Reserved stock has been released.');
          },
        },
      });
      rzp.open();
    } catch (err) {
      setError(err.message || 'Checkout failed. Please review your cart and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedOrder) {
    return (
      <CustomerLayout>
        <div className="max-w-2xl mx-auto px-4 py-12">
          <Card className="p-8 text-center space-y-4">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-green-100 text-brand-800 flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h1 className="text-2xl font-bold text-ink-primary">Order Confirmed</h1>
            <p className="text-sm text-ink-secondary">
              Order <strong className="font-mono">{confirmedOrder.order_number}</strong> has been
              sent to <strong>{confirmedOrder.store_name}</strong>.
            </p>
            <div className="bg-surface-canvas border border-gray-200 rounded-xl p-4 text-sm flex justify-between">
              <span className="text-ink-secondary">Total ({confirmedOrder.payment_method})</span>
              <span className="font-bold tabular-nums">{formatCurrency(confirmedOrder.total_amount)}</span>
            </div>
            <div className="flex justify-center gap-3 pt-2">
              <Link to="/">
                <Button variant="outline">Continue Shopping</Button>
              </Link>
              <Link to="/orders">
                <Button>View My Orders</Button>
              </Link>
            </div>
          </Card>
        </div>
      </CustomerLayout>
    );
  }

  return (
    <CustomerLayout>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <h1 className="text-2xl font-bold text-ink-primary">Checkout</h1>

        {loading ? (
          <LoadingSpinner label="Preparing checkout..." />
        ) : cart.items.length === 0 ? (
          <Card className="p-8">
            <EmptyState
              title="Your cart is empty"
              description="Add items before proceeding to checkout."
              actionLabel="Browse Stores"
              onAction={() => navigate('/')}
            />
          </Card>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-5">
              {error && <InlineAlert tone="error">{error}</InlineAlert>}

              {/* Step 1: Delivery Address */}
              <Card className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-ink-primary flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-brand-800" />
                    1. Delivery Address
                  </h2>
                  <Link to="/account" className="text-xs font-semibold text-brand-800 hover:underline">
                    Manage addresses
                  </Link>
                </div>
                {addresses.length === 0 ? (
                  <InlineAlert tone="warning">
                    No saved addresses found. Please add a delivery address in My Account first.
                  </InlineAlert>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {addresses.map((addr) => {
                      const active = selectedAddressId === addr.id;
                      return (
                        <button
                          key={addr.id}
                          type="button"
                          onClick={() => {
                            setSelectedAddressId(addr.id);
                            fetchPreview(addr.id, appliedCoupon);
                          }}
                          className={cn(
                            'text-left p-4 rounded-xl border transition-colors',
                            active
                              ? 'border-brand-800 bg-brand-50'
                              : 'border-gray-200 hover:border-gray-300 bg-white',
                          )}
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-semibold text-sm text-ink-primary">{addr.label}</span>
                            {addr.is_default && <Badge tone="success">Default</Badge>}
                          </div>
                          <p className="text-xs text-ink-secondary">
                            {addr.line1}, {addr.city} {addr.postal_code}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </Card>

              {/* Step 2: Payment Method */}
              <Card className="p-6 space-y-4">
                <h2 className="text-base font-semibold text-ink-primary flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-brand-800" />
                  2. Payment Method
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    { key: 'COD', title: 'Cash on Delivery', desc: 'Pay when your order arrives', Icon: Wallet },
                    { key: 'RAZORPAY', title: 'Razorpay Online', desc: 'UPI, Card, Netbanking (Test Mode)', Icon: ShieldCheck },
                  ].map(({ key, title, desc, Icon }) => {
                    const active = paymentMethod === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setPaymentMethod(key)}
                        className={cn(
                          'text-left p-4 rounded-xl border flex items-start gap-3 transition-colors',
                          active
                            ? 'border-brand-800 bg-brand-50'
                            : 'border-gray-200 hover:border-gray-300 bg-white',
                        )}
                      >
                        <Icon className="w-5 h-5 text-brand-800 mt-0.5 shrink-0" />
                        <div>
                          <p className="text-sm font-semibold text-ink-primary">{title}</p>
                          <p className="text-xs text-ink-muted">{desc}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </Card>

              {/* Notes */}
              <Card className="p-6 space-y-2">
                <label htmlFor="co-notes" className="text-sm font-semibold text-ink-primary">
                  Delivery instructions (optional)
                </label>
                <Textarea
                  id="co-notes"
                  rows={2}
                  placeholder="Ring bell, leave at gate, etc."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </Card>
            </div>

            {/* Summary */}
            <Card className="p-6 h-fit space-y-5">
              <h2 className="text-base font-semibold text-ink-primary">Order Summary</h2>

              <div className="flex gap-2">
                <Input
                  placeholder="Coupon code"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                />
                <Button variant="outline" size="sm" onClick={handleApplyCoupon}>
                  <Tag className="w-3.5 h-3.5 mr-1" />
                  Apply
                </Button>
              </div>
              {appliedCoupon && (
                <p className="text-xs text-green-700 font-medium">
                  Applied coupon: <strong>{appliedCoupon}</strong>
                </p>
              )}

              <div className="space-y-2 text-sm border-t border-gray-100 pt-4">
                <div className="flex justify-between">
                  <span className="text-ink-secondary">Subtotal</span>
                  <span className="tabular-nums">{formatCurrency(summary?.subtotal ?? cart.subtotal)}</span>
                </div>
                {Number(summary?.discount_amount || 0) > 0 && (
                  <div className="flex justify-between text-green-700">
                    <span>Discount</span>
                    <span className="tabular-nums">-{formatCurrency(summary.discount_amount)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-ink-secondary">Tax</span>
                  <span className="tabular-nums">{formatCurrency(summary?.tax_amount ?? cart.tax_amount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-secondary">Delivery Fee</span>
                  <span className="tabular-nums">
                    {summary ? formatCurrency(summary.delivery_fee) : 'Calculated on address'}
                  </span>
                </div>
                <div className="flex justify-between pt-3 border-t border-gray-200 font-bold text-base">
                  <span>Total</span>
                  <span className="tabular-nums">
                    {formatCurrency(summary?.total_amount ?? Number(cart.subtotal) + Number(cart.tax_amount))}
                  </span>
                </div>
              </div>

              <Button
                className="w-full"
                size="lg"
                loading={submitting}
                disabled={addresses.length === 0 || !selectedAddressId}
                onClick={handlePlaceOrder}
              >
                {paymentMethod === 'COD' ? 'Place COD Order' : 'Proceed to Razorpay Pay'}
              </Button>
              <p className="text-[11px] text-ink-muted text-center">
                Prices, stock, coupons, and signatures are always verified on the server.
              </p>
            </Card>
          </div>
        )}
      </div>
    </CustomerLayout>
  );
}
