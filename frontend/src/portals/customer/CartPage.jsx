import { Link, useNavigate } from 'react-router-dom';
import { ShoppingCart, Store, Trash2 } from 'lucide-react';
import CustomerLayout from './CustomerLayout.jsx';
import { useCart } from '../../app/CartContext.jsx';
import { Button, Card } from '../../shared/components/ui/index.js';
import QuantityStepper from '../../shared/components/commerce/QuantityStepper.jsx';
import { EmptyState } from '../../shared/components/feedback/index.js';
import { formatCurrency } from '../../shared/utils/format.js';

export default function CartPage() {
  const { cart, updateQuantity, removeItem, clearAll } = useCart();
  const navigate = useNavigate();

  return (
    <CustomerLayout>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-ink-primary">Shopping Cart</h1>
          {cart.items.length > 0 && (
            <button type="button" onClick={clearAll} className="text-sm font-medium text-red-700 hover:underline">
              Clear cart
            </button>
          )}
        </div>

        {cart.items.length === 0 ? (
          <Card className="p-8">
            <EmptyState
              icon={ShoppingCart}
              title="Your cart is empty"
              description="Explore nearby neighborhood stores to add products to your cart."
              actionLabel="Browse Stores"
              onAction={() => navigate('/')}
            />
          </Card>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-3">
              <div className="flex items-center gap-2 text-sm text-ink-secondary px-1">
                <Store className="w-4 h-4 text-brand-800" />
                <span>
                  Ordering from <strong className="text-ink-primary">{cart.store_name}</strong>
                </span>
              </div>
              {cart.items.map((item) => (
                <Card key={item.id} className="p-4 flex items-center gap-4">
                  <div className="flex-1 min-w-0">
                    <Link to={`/products/${item.product_id}`} className="font-semibold text-ink-primary hover:text-brand-800">
                      {item.product_name}
                    </Link>
                    <p className="text-xs text-ink-muted mt-0.5">
                      {item.unit} · {formatCurrency(item.unit_price)} each
                    </p>
                  </div>
                  <QuantityStepper
                    value={item.quantity}
                    max={item.available_quantity}
                    onChange={(qty) => updateQuantity(item.id, qty)}
                  />
                  <span className="w-24 text-right font-semibold tabular-nums text-sm">
                    {formatCurrency(item.line_total)}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    aria-label={`Remove ${item.product_name}`}
                    className="p-1.5 text-ink-muted hover:text-red-700"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </Card>
              ))}
            </div>

            <Card className="p-6 h-fit space-y-4">
              <h2 className="text-base font-semibold text-ink-primary">Order Summary</h2>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-ink-secondary">Items ({cart.item_count})</span>
                  <span className="tabular-nums">{formatCurrency(cart.subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-secondary">Estimated Tax</span>
                  <span className="tabular-nums">{formatCurrency(cart.tax_amount)}</span>
                </div>
                <div className="flex justify-between pt-3 border-t border-gray-200 font-bold text-base">
                  <span>Estimated Total</span>
                  <span className="tabular-nums">
                    {formatCurrency(Number(cart.subtotal) + Number(cart.tax_amount))}
                  </span>
                </div>
              </div>
              <Link to="/checkout" className="block">
                <Button className="w-full" size="lg">
                  Proceed to Checkout
                </Button>
              </Link>
              <p className="text-xs text-ink-muted text-center">
                Final delivery fee, coupons, and stock are verified securely on checkout.
              </p>
            </Card>
          </div>
        )}
      </div>
    </CustomerLayout>
  );
}
