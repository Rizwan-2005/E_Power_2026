import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, MapPin, Package, Phone } from 'lucide-react';
import CustomerLayout from './CustomerLayout.jsx';
import { useCart } from '../../app/CartContext.jsx';
import { apiClient } from '../../shared/api/client.js';
import { ENDPOINTS } from '../../shared/api/endpoints.js';
import { Badge, Card } from '../../shared/components/ui/index.js';
import ProductCard from '../../shared/components/commerce/ProductCard.jsx';
import { EmptyState, ErrorState, LoadingSpinner } from '../../shared/components/feedback/index.js';
import { formatCurrency } from '../../shared/utils/format.js';

export default function StoreDetailPage() {
  const { slug } = useParams();
  const { cart, addItem, updateQuantity } = useCart();
  const [store, setStore] = useState(null);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [sRes, pRes] = await Promise.all([
        apiClient.get(ENDPOINTS.public.storeDetail(slug)),
        apiClient.get(`${ENDPOINTS.public.products}?store=${encodeURIComponent(slug)}&page_size=50`),
      ]);
      setStore(sRes.data?.data?.store ?? null);
      setProducts(pRes.data?.data?.items ?? []);
    } catch (err) {
      setError(err.message || 'Store not found.');
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    load();
  }, [load]);

  const cartByProduct = new Map((cart.items || []).map((item) => [item.product_id, item]));

  return (
    <CustomerLayout>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <Link to="/" className="inline-flex items-center text-sm font-medium text-ink-secondary hover:text-brand-800">
          <ArrowLeft className="w-4 h-4 mr-1.5" />
          Back to stores
        </Link>

        {loading ? (
          <LoadingSpinner label="Loading store..." />
        ) : error || !store ? (
          <Card className="p-6">
            <ErrorState message={error || 'Store not found.'} onRetry={load} />
          </Card>
        ) : (
          <>
            <Card className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-2xl font-bold text-ink-primary">{store.name}</h1>
                  <Badge tone={store.is_open ? 'success' : 'neutral'}>
                    {store.is_open ? 'Open Now' : 'Closed'}
                  </Badge>
                </div>
                <p className="text-sm text-ink-secondary">{store.description || store.category_name}</p>
                <div className="flex flex-wrap items-center gap-4 text-xs text-ink-muted pt-1">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-brand-800" />
                    {store.address_line}, {store.city}
                  </span>
                  {store.phone && (
                    <span className="inline-flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5 text-brand-800" />
                      {store.phone}
                    </span>
                  )}
                  <span>Min order: {formatCurrency(store.min_order_amount)}</span>
                </div>
              </div>
            </Card>

            {products.length === 0 ? (
              <Card className="p-6">
                <EmptyState
                  icon={Package}
                  title="No products in this store yet"
                  description="Check back soon as new items are stocked."
                />
              </Card>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                {products.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    cartItem={cartByProduct.get(product.id)}
                    onAdd={addItem}
                    onUpdateQuantity={updateQuantity}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </CustomerLayout>
  );
}
