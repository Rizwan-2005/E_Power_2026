import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Package, ShoppingCart, Store } from 'lucide-react';
import CustomerLayout from './CustomerLayout.jsx';
import { useCart } from '../../app/CartContext.jsx';
import { apiClient } from '../../shared/api/client.js';
import { ENDPOINTS } from '../../shared/api/endpoints.js';
import { Badge, Button, Card, SmartImage } from '../../shared/components/ui/index.js';
import QuantityStepper from '../../shared/components/commerce/QuantityStepper.jsx';
import { ErrorState, LoadingSpinner } from '../../shared/components/feedback/index.js';
import { formatCurrency } from '../../shared/utils/format.js';
import { cn } from '../../shared/utils/cn.js';

export default function ProductDetailPage() {
  const { id } = useParams();
  const { addItem } = useCart();
  const [product, setProduct] = useState(null);
  const [activeImage, setActiveImage] = useState(0);
  const [qty, setQty] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get(ENDPOINTS.public.productDetail(id));
      setProduct(res.data?.data?.product ?? null);
      setActiveImage(0);
    } catch (err) {
      setError(err.message || 'Product not found.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const images = product?.images || [];
  const currentImg = images[activeImage]?.image || product?.primary_image;
  const available = product?.inventory?.available_quantity ?? 0;
  const canOrder = Boolean(product?.is_orderable && available > 0);
  const stockStatus = product?.inventory?.stock_status;

  return (
    <CustomerLayout>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <Link to="/" className="inline-flex items-center text-sm font-medium text-ink-secondary hover:text-brand-800">
          <ArrowLeft className="w-4 h-4 mr-1.5" />
          Back to shopping
        </Link>

        {loading ? (
          <LoadingSpinner label="Loading product details..." />
        ) : error || !product ? (
          <Card className="p-6"><ErrorState message={error || 'Product not found.'} onRetry={load} /></Card>
        ) : (
          <Card className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Image gallery */}
            <div className="space-y-3">
              <div className="aspect-square rounded-2xl bg-ivory-100 border border-gray-200 overflow-hidden flex items-center justify-center">
                <SmartImage
                  src={currentImg}
                  alt={product.name}
                  loading="eager"
                  fallback={
                    <div className="flex flex-col items-center gap-2 text-ink-muted/50">
                      <Package className="w-16 h-16" strokeWidth={1.25} />
                      <span className="text-xs font-medium">No product photo available</span>
                    </div>
                  }
                />
              </div>
              {images.length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {images.map((img, idx) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setActiveImage(idx)}
                      className={cn(
                        'w-16 h-16 rounded-xl border-2 overflow-hidden shrink-0 transition-colors',
                        idx === activeImage ? 'border-brand-800' : 'border-gray-200 hover:border-gray-300',
                      )}
                    >
                      <SmartImage src={img.image} alt={img.alt_text || product.name} />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Details */}
            <div className="flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="flex items-center gap-2 flex-wrap">
                  {product.category_name && <Badge tone="neutral">{product.category_name}</Badge>}
                  <Badge
                    tone={
                      stockStatus === 'IN_STOCK'
                        ? 'success'
                        : stockStatus === 'LOW_STOCK'
                          ? 'warning'
                          : 'danger'
                    }
                  >
                    {canOrder ? `${available} in stock` : (stockStatus || 'OUT_OF_STOCK').replaceAll('_', ' ')}
                  </Badge>
                </div>

                <h1 className="text-2xl sm:text-3xl font-bold text-ink-primary tracking-tight">
                  {product.name}
                </h1>
                <p className="text-sm text-ink-muted">
                  {product.unit} · SKU: {product.sku}
                </p>

                <Link
                  to={`/stores/${product.store_slug}`}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-800 hover:underline"
                >
                  <Store className="w-4 h-4" />
                  Sold by {product.store_name}
                </Link>

                <div className="pt-2 flex items-baseline gap-3">
                  <span className="text-3xl font-bold text-ink-primary tabular-nums">
                    {formatCurrency(product.price)}
                  </span>
                  {product.compare_at_price && Number(product.compare_at_price) > Number(product.price) && (
                    <span className="text-base text-ink-muted line-through tabular-nums">
                      {formatCurrency(product.compare_at_price)}
                    </span>
                  )}
                </div>
                {Number(product.tax_rate) > 0 && (
                  <p className="text-xs text-ink-muted">Applicable tax: {product.tax_rate}%</p>
                )}

                <p className="text-sm text-ink-secondary leading-relaxed pt-2">
                  {product.description || 'Fresh quality product sourced directly from a verified neighborhood store.'}
                </p>
              </div>

              <div className="pt-4 border-t border-gray-200 flex flex-wrap items-center gap-4">
                <QuantityStepper
                  value={qty}
                  max={Math.max(1, available)}
                  disabled={!canOrder}
                  onChange={(next) => setQty(Math.max(1, Math.min(available, next)))}
                />
                <Button
                  size="lg"
                  className="flex-1 min-w-[180px]"
                  disabled={!canOrder}
                  onClick={() => addItem(product.id, qty)}
                >
                  <ShoppingCart className="w-4 h-4 mr-2" />
                  {canOrder ? 'Add to Cart' : 'Unavailable'}
                </Button>
              </div>
            </div>
          </Card>
        )}
      </div>
    </CustomerLayout>
  );
}
