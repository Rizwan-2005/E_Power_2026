import { Link } from 'react-router-dom';
import { MapPin, Star, Store as StoreIcon } from 'lucide-react';
import { Badge, Card, SmartImage } from '../ui/index.js';
import { formatCurrency } from '../../utils/format.js';

export default function StoreCard({ store }) {
  return (
    <Link to={`/stores/${store.slug}`} className="block group">
      <Card className="overflow-hidden h-full border-gray-200/80 hover:shadow-elevated hover:border-brand-200 transition-all duration-200">
        <div className="aspect-[16/9] bg-ivory-100 relative overflow-hidden">
          <SmartImage
            src={store.banner || store.logo}
            alt={store.name}
            fallbackSrc="/images/stores/green-valley-fresh.webp"
            className="group-hover:scale-[1.03] transition-transform duration-300"
            fallback={
              <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-brand-50 via-ivory-100 to-navy-50 text-brand-800/50">
                <StoreIcon className="w-10 h-10" strokeWidth={1.4} />
              </div>
            }
          />
          <div className="absolute inset-0 bg-gradient-to-t from-navy-900/35 via-transparent to-transparent pointer-events-none" />
          <div className="absolute top-3 left-3">
            <Badge
              tone={store.is_open ? 'success' : 'neutral'}
              className="shadow-sm backdrop-blur-sm bg-white/95 text-ink-primary"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${store.is_open ? 'bg-brand-600' : 'bg-gray-400'}`}
                aria-hidden="true"
              />
              {store.is_open ? 'Open Now' : 'Closed'}
            </Badge>
          </div>
          {Number(store.review_count) > 0 && (
            <span className="absolute top-3 right-3 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-white/95 text-ink-primary shadow-sm">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
              {Number(store.avg_rating).toFixed(1)}
            </span>
          )}
        </div>
        <div className="p-4 space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-[15px] font-semibold text-ink-primary line-clamp-1 group-hover:text-brand-800 transition-colors">
              {store.name}
            </h3>
          </div>
          <p className="text-xs text-ink-muted">{store.category_name || 'Neighborhood Store'}</p>
          <div className="flex items-center justify-between text-xs text-ink-secondary pt-2.5 border-t border-gray-100">
            <span className="inline-flex items-center gap-1 truncate">
              <MapPin className="w-3.5 h-3.5 text-brand-800 shrink-0" />
              {store.distance_km != null ? `${store.distance_km} km away` : store.city}
            </span>
            <span className="tabular-nums font-medium shrink-0">
              Min {formatCurrency(store.min_order_amount)}
            </span>
          </div>
        </div>
      </Card>
    </Link>
  );
}
