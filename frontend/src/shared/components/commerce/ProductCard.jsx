import { Link } from 'react-router-dom';
import { Package, Plus, Star } from 'lucide-react';
import { Badge, Button, Card, SmartImage } from '../ui/index.js';
import QuantityStepper from './QuantityStepper.jsx';
import { formatCurrency } from '../../utils/format.js';

export default function ProductCard({ product, cartItem, onAdd, onUpdateQuantity }) {
  const stockStatus = product.inventory?.stock_status;
  const available = product.inventory?.available_quantity ?? 0;
  const canOrder = Boolean(product.is_orderable && available > 0);
  const hasDiscount =
    product.compare_at_price && Number(product.compare_at_price) > Number(product.price);
  const discountPct = hasDiscount
    ? Math.round(
        ((Number(product.compare_at_price) - Number(product.price)) /
          Number(product.compare_at_price)) *
          100,
      )
    : 0;

  return (
    <Card className="overflow-hidden flex flex-col h-full border-gray-200/80 hover:shadow-elevated hover:border-brand-200 transition-all duration-200 group">
      <Link
        to={`/products/${product.id}`}
        className="aspect-square bg-ivory-100 relative overflow-hidden block"
      >
        <SmartImage
          src={product.primary_image}
          alt={product.name}
          className="group-hover:scale-[1.04] transition-transform duration-300"
          fallback={
            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-ivory-100 to-brand-50 text-brand-800/45 gap-1.5">
              <Package className="w-10 h-10" strokeWidth={1.4} />
              <span className="text-[11px] font-medium text-ink-muted">No photo yet</span>
            </div>
          }
        />
        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-start justify-between gap-1.5 pointer-events-none">
          <div className="flex flex-col gap-1">
            {hasDiscount && discountPct >= 5 && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-brand-800 text-white shadow-sm">
                {discountPct}% OFF
              </span>
            )}
            {stockStatus === 'LOW_STOCK' && (
              <Badge tone="warning" className="shadow-sm">
                Only {available} left
              </Badge>
            )}
            {!canOrder && (
              <Badge tone="danger" className="shadow-sm">
                {stockStatus === 'UNAVAILABLE' ? 'Unavailable' : 'Out of Stock'}
              </Badge>
            )}
          </div>
          {Number(product.review_count) > 0 && (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-white/95 text-ink-primary shadow-sm">
              <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
              {Number(product.avg_rating).toFixed(1)}
            </span>
          )}
        </div>
      </Link>

      <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium text-brand-800/80 truncate">{product.store_name}</p>
          <Link to={`/products/${product.id}`} className="block mt-0.5">
            <h3 className="text-sm font-semibold text-ink-primary line-clamp-2 leading-snug group-hover:text-brand-800 transition-colors">
              {product.name}
            </h3>
          </Link>
          <p className="text-xs text-ink-muted mt-0.5">{product.unit}</p>
        </div>

        <div className="flex items-end justify-between gap-2 pt-2 border-t border-gray-100">
          <div>
            <p className="text-[15px] font-bold text-ink-primary tabular-nums">
              {formatCurrency(product.price)}
            </p>
            {hasDiscount && (
              <p className="text-[11px] text-ink-muted line-through tabular-nums">
                {formatCurrency(product.compare_at_price)}
              </p>
            )}
          </div>

          {cartItem ? (
            <QuantityStepper
              value={cartItem.quantity}
              max={available}
              onChange={(nextQty) => onUpdateQuantity(cartItem.id, nextQty)}
            />
          ) : (
            <Button
              size="sm"
              variant="outline"
              disabled={!canOrder}
              onClick={() => onAdd(product.id, 1)}
              className="h-8 px-3 text-xs font-semibold border-brand-800 text-brand-800 hover:bg-brand-800 hover:text-white"
            >
              <Plus className="w-3.5 h-3.5 mr-0.5" />
              Add
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
