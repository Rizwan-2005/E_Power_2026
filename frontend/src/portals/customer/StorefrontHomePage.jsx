import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Clock,
  Compass,
  Map as MapIcon,
  MapPin,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Store as StoreIcon,
  Tag,
  Truck,
} from 'lucide-react';
import CustomerLayout from './CustomerLayout.jsx';
import { useCart } from '../../app/CartContext.jsx';
import { apiClient } from '../../shared/api/client.js';
import { ENDPOINTS } from '../../shared/api/endpoints.js';
import { Button, Card, SmartImage } from '../../shared/components/ui/index.js';
import StoreCard from '../../shared/components/commerce/StoreCard.jsx';
import ProductCard from '../../shared/components/commerce/ProductCard.jsx';
import StoreMap from '../../shared/components/maps/StoreMap.jsx';
import { EmptyState, ErrorState } from '../../shared/components/feedback/index.js';
import { cn } from '../../shared/utils/cn.js';

const CATEGORY_FALLBACK_IMAGES = {
  groceries: '/images/categories/groceries.webp',
  'fruits-vegetables': '/images/categories/fruits-vegetables.webp',
  'dairy-bakery': '/images/categories/dairy-bakery.webp',
  'household-essentials': '/images/categories/household-essentials.webp',
};

const WHY_CHOOSE_ITEMS = [
  {
    Icon: ShieldCheck,
    title: 'Verified Local Stores',
    desc: 'Every neighborhood vendor is admin-approved before selling on localEpower.',
  },
  {
    Icon: Clock,
    title: 'Real-Time Inventory',
    desc: 'Live stock checks prevent out-of-stock surprises during checkout.',
  },
  {
    Icon: Truck,
    title: 'Smart Local Delivery',
    desc: 'Track order status updates and delivery routes right from pickup to doorstep.',
  },
  {
    Icon: Tag,
    title: 'Transparent Pricing',
    desc: 'Honest store prices, clear delivery fees, and verified backend discounts.',
  },
];

function StoreSkeletons() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
      {[1, 2, 3, 4].map((i) => (
        <Card key={i} className="overflow-hidden animate-pulse">
          <div className="aspect-[16/9] bg-ivory-200" />
          <div className="p-4 space-y-2.5">
            <div className="h-4 w-2/3 bg-ivory-200 rounded" />
            <div className="h-3 w-1/3 bg-ivory-200 rounded" />
            <div className="h-3 w-full bg-ivory-200 rounded pt-2" />
          </div>
        </Card>
      ))}
    </div>
  );
}

export default function StorefrontHomePage() {
  const { cart, location, setLocation, addItem, updateQuantity } = useCart();
  const [categories, setCategories] = useState([]);
  const [selectedCat, setSelectedCat] = useState('');
  const [stores, setStores] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showMap, setShowMap] = useState(false);

  const locLat = location.lat;
  const locLng = location.lng;
  const locRadius = location.radius_km || 10;

  const loadStorefront = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const storeParams = new URLSearchParams();
      if (locLat != null && locLng != null) {
        storeParams.set('lat', locLat);
        storeParams.set('lng', locLng);
        storeParams.set('radius_km', locRadius);
      }
      if (selectedCat) storeParams.set('category', selectedCat);

      const prodParams = new URLSearchParams();
      if (selectedCat) prodParams.set('category', selectedCat);
      prodParams.set('page_size', '12');

      const [catRes, storeRes, prodRes] = await Promise.all([
        apiClient.get(ENDPOINTS.public.categories),
        apiClient.get(`${ENDPOINTS.public.nearbyStores}?${storeParams.toString()}`),
        apiClient.get(`${ENDPOINTS.public.products}?${prodParams.toString()}`),
      ]);
      setCategories(catRes.data?.data?.items ?? []);
      setStores(storeRes.data?.data?.items ?? []);
      setProducts(prodRes.data?.data?.items ?? []);
    } catch (err) {
      setError(err.message || 'Unable to load storefront.');
    } finally {
      setLoading(false);
    }
  }, [locLat, locLng, locRadius, selectedCat]);

  useEffect(() => {
    loadStorefront();
  }, [loadStorefront]);

  const cartByProduct = new Map((cart.items || []).map((item) => [item.product_id, item]));
  const discountedProducts = products.filter(
    (p) => p.compare_at_price && Number(p.compare_at_price) > Number(p.price),
  );
  const featuredProducts =
    products.length > 4 ? products.filter((p) => p.is_featured).slice(0, 4) : [];
  const ratedStores = stores.filter((s) => Number(s.review_count) > 0);

  const handleOpenLocation = () => {
    window.dispatchEvent(new CustomEvent('localepower:open-location'));
  };

  const handleExpandRadius = () => {
    const nextRadius = Math.min(50, (Number(locRadius) || 10) + 15);
    setLocation({ ...location, radius_km: nextRadius });
  };

  const handleShowAllStores = () => {
    setLocation({ label: 'All areas', lat: null, lng: null, radius_km: 10 });
  };

  return (
    <CustomerLayout>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-12">
        {/* Hero Banner */}
        <section className="relative rounded-3xl overflow-hidden shadow-elevated bg-hero-forest text-white min-h-[300px] sm:min-h-[360px] flex items-center">
          <img
            src="/images/hero-grocery.webp"
            alt="Fresh neighborhood groceries, leafy greens, sourdough bread, mangoes, and milk in a canvas market bag"
            className="absolute inset-0 w-full h-full object-cover object-right opacity-95"
            loading="eager"
          />
          <div
            className="absolute inset-0 bg-gradient-to-r from-[#093420]/95 via-[#0F5132]/82 to-[#0B1F3A]/20"
            aria-hidden="true"
          />
          <div className="relative z-10 p-7 sm:p-12 lg:p-14 max-w-2xl space-y-5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white/15 backdrop-blur-sm text-green-50 border border-white/15">
              <Sparkles className="w-3.5 h-3.5 text-brand-200" />
              Fresh from your neighborhood
            </span>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.12]">
              Everyday essentials delivered from trusted local stores.
            </h1>
            <p className="text-green-50/90 text-sm sm:text-base max-w-xl leading-relaxed">
              Shop real-time inventory across verified neighborhood vendors with transparent
              pricing and smart local delivery on{' '}
              <span className="font-brand-wordmark font-bold text-white">localEpower</span>.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link to="/search">
                <Button variant="light" size="lg" className="font-semibold">
                  Explore Products
                  <ArrowRight className="w-4 h-4 ml-1.5" />
                </Button>
              </Link>
              <Button
                variant="outline"
                size="lg"
                onClick={handleOpenLocation}
                className="bg-navy-900/40 backdrop-blur-sm border-white/35 text-white hover:bg-white/15"
              >
                <MapPin className="w-4 h-4 mr-1.5" />
                Find Nearby Stores
              </Button>
            </div>
          </div>
        </section>

        {/* Popular Shopping Categories */}
        {categories.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-end justify-between gap-2">
              <div>
                <h2 className="text-xl font-bold text-ink-primary tracking-tight">
                  Popular Shopping Categories
                </h2>
                <p className="text-sm text-ink-muted mt-0.5">
                  Browse fresh produce, daily dairy, pantry staples, and home essentials.
                </p>
              </div>
              {selectedCat && (
                <button
                  type="button"
                  onClick={() => setSelectedCat('')}
                  className="text-xs font-semibold text-brand-800 hover:underline"
                >
                  Clear filter
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
              <button
                type="button"
                onClick={() => setSelectedCat('')}
                className={cn(
                  'group rounded-2xl border p-3 bg-white text-left transition-all flex flex-col items-center gap-2.5 shadow-card hover:shadow-elevated',
                  !selectedCat
                    ? 'border-brand-800 ring-2 ring-brand-800/15'
                    : 'border-gray-200/80 hover:border-brand-200',
                )}
              >
                <div className="w-full aspect-[4/3] rounded-xl bg-gradient-to-br from-brand-800 to-navy-800 text-white flex flex-col items-center justify-center gap-1">
                  <ShoppingBag className="w-7 h-7" strokeWidth={1.6} />
                  <span className="text-[11px] font-medium text-green-100">View all</span>
                </div>
                <span className="text-sm font-semibold text-ink-primary">All Categories</span>
              </button>

              {categories.map((cat) => {
                const imgSrc = cat.image || CATEGORY_FALLBACK_IMAGES[cat.slug] || '';
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCat(cat.slug)}
                    className={cn(
                      'group rounded-2xl border p-3 bg-white text-left transition-all flex flex-col items-center gap-2.5 shadow-card hover:shadow-elevated',
                      selectedCat === cat.slug
                        ? 'border-brand-800 ring-2 ring-brand-800/15'
                        : 'border-gray-200/80 hover:border-brand-200',
                    )}
                  >
                    <div className="w-full aspect-[4/3] rounded-xl overflow-hidden bg-ivory-100">
                      <SmartImage
                        src={imgSrc}
                        alt={cat.name}
                        className="group-hover:scale-105 transition-transform duration-300"
                        fallback={
                          <div className="w-full h-full flex items-center justify-center text-brand-800/50 bg-brand-50">
                            <StoreIcon className="w-7 h-7" />
                          </div>
                        }
                      />
                    </div>
                    <span className="text-sm font-semibold text-ink-primary text-center line-clamp-1">
                      {cat.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {error ? (
          <Card className="p-6">
            <ErrorState message={error} onRetry={loadStorefront} />
          </Card>
        ) : (
          <>
            {/* Nearby Stores */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="text-xl font-bold text-ink-primary tracking-tight">
                    {location.lat != null ? `Stores near ${location.label}` : 'Approved Neighborhood Stores'}
                  </h2>
                  <p className="text-sm text-ink-muted mt-0.5">
                    {location.lat != null
                      ? `Showing verified stores within ${locRadius} km.`
                      : 'Verified local stores ready for doorstep delivery.'}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {!loading && (
                    <span className="text-xs font-medium text-ink-muted">{stores.length} store(s)</span>
                  )}
                  {stores.length > 0 && (
                    <Button
                      size="sm"
                      variant={showMap ? 'primary' : 'outline'}
                      onClick={() => setShowMap((v) => !v)}
                    >
                      <MapIcon className="w-3.5 h-3.5 mr-1.5" />
                      {showMap ? 'Hide Map' : 'Map View'}
                    </Button>
                  )}
                </div>
              </div>

              {loading ? (
                <StoreSkeletons />
              ) : (
                <>
                  {showMap && stores.length > 0 && (
                    <StoreMap stores={stores} customerLocation={location} />
                  )}
                  {stores.length === 0 ? (
                    <Card className="p-8 sm:p-10 bg-marketplace-pattern border-gray-200/80">
                      <div className="flex flex-col md:flex-row items-center gap-8 max-w-3xl mx-auto">
                        <div className="w-56 sm:w-64 shrink-0 rounded-2xl overflow-hidden shadow-card border border-white bg-ivory-100">
                          <img
                            src="/images/empty-stores.webp"
                            alt="Illustration of a quiet neighborhood corner shop with a map pin"
                            className="w-full h-auto object-cover"
                            loading="lazy"
                          />
                        </div>
                        <div className="text-center md:text-left space-y-3">
                          <h3 className="text-xl font-bold text-navy-900">
                            No stores available in this area yet
                          </h3>
                          <p className="text-sm text-ink-secondary leading-relaxed">
                            {location.lat != null
                              ? `We couldn’t find approved stores within ${locRadius} km of ${location.label}. Try expanding your search radius, picking another location, or browsing all approved stores.`
                              : 'No approved stores match this category right now. Try switching categories or checking back soon.'}
                          </p>
                          <div className="flex flex-wrap justify-center md:justify-start gap-2.5 pt-2">
                            <Button size="sm" onClick={handleOpenLocation}>
                              <MapPin className="w-3.5 h-3.5 mr-1.5" />
                              Change Location
                            </Button>
                            {location.lat != null && locRadius < 50 && (
                              <Button size="sm" variant="outline" onClick={handleExpandRadius}>
                                <Compass className="w-3.5 h-3.5 mr-1.5" />
                                Expand Radius (+15 km)
                              </Button>
                            )}
                            {location.lat != null && (
                              <Button size="sm" variant="ghost" onClick={handleShowAllStores}>
                                Show All Stores
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>
                    </Card>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                      {stores.map((store) => (
                        <StoreCard key={store.id} store={store} />
                      ))}
                    </div>
                  )}
                </>
              )}
            </section>

            {/* Fresh & Popular Products */}
            <section className="space-y-4">
              <div className="flex items-end justify-between gap-2">
                <div>
                  <h2 className="text-xl font-bold text-ink-primary tracking-tight">
                    Fresh &amp; Popular Products
                  </h2>
                  <p className="text-sm text-ink-muted mt-0.5">
                    Handpicked everyday items stocked directly by local vendors.
                  </p>
                </div>
                <Link to="/search" className="text-sm font-semibold text-brand-800 hover:underline shrink-0">
                  View all →
                </Link>
              </div>
              {loading ? (
                <StoreSkeletons />
              ) : products.length === 0 ? (
                <Card className="p-6">
                  <EmptyState
                    icon={ShoppingBag}
                    title="No products listed yet"
                    description="Approved vendors will appear here as they publish items."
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
            </section>

            {/* Best-Selling & Featured (only shown when enough distinct products exist) */}
            {!loading && featuredProducts.length > 0 && (
              <section className="space-y-4">
                <div>
                  <h2 className="text-xl font-bold text-ink-primary tracking-tight">
                    Best-Selling Picks
                  </h2>
                  <p className="text-sm text-ink-muted mt-0.5">
                    Customer favorites featured by our approved neighborhood stores.
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {featuredProducts.map((product) => (
                    <ProductCard
                      key={`feat-${product.id}`}
                      product={product}
                      cartItem={cartByProduct.get(product.id)}
                      onAdd={addItem}
                      onUpdateQuantity={updateQuantity}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* Special Offers & Discounts */}
            <section className="rounded-3xl overflow-hidden bg-navy-surface text-white shadow-elevated p-7 sm:p-10 relative">
              <div
                className="absolute -right-16 -top-16 w-64 h-64 rounded-full bg-brand-500/15 pointer-events-none"
                aria-hidden="true"
              />
              <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-2.5 max-w-xl">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white/15 text-green-100">
                    <Tag className="w-3.5 h-3.5" />
                    Special Offers &amp; Savings
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
                    {discountedProducts.length > 0
                      ? `${discountedProducts.length} item(s) on store discount right now`
                      : 'Fresh savings on your first neighborhood order'}
                  </h2>
                  <p className="text-sm text-green-100/90 leading-relaxed">
                    Apply eligible promo codes such as{' '}
                    <span className="font-mono font-bold px-2 py-0.5 rounded bg-white/15 text-white">
                      WELCOME10
                    </span>{' '}
                    at checkout for verified server-calculated discounts.
                  </p>
                </div>
                <Link to="/search?in_stock=true" className="shrink-0">
                  <Button variant="light" size="lg" className="font-semibold">
                    Shop Offers
                    <ArrowRight className="w-4 h-4 ml-1.5" />
                  </Button>
                </Link>
              </div>
            </section>

            {/* Why Choose localEpower */}
            <section className="space-y-6">
              <div className="text-center max-w-2xl mx-auto">
                <h2 className="text-2xl font-bold text-ink-primary tracking-tight">
                  Why choose{' '}
                  <span className="font-brand-wordmark text-navy-900">localEpower</span>?
                </h2>
                <p className="text-sm text-ink-secondary mt-1.5">
                  Built for trustworthy local commerce — connecting communities without hidden
                  markups.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {WHY_CHOOSE_ITEMS.map(({ Icon, title, desc }) => (
                  <Card
                    key={title}
                    className="p-6 bg-white/95 border-gray-200/80 hover:border-brand-200 hover:shadow-elevated transition-all space-y-3"
                  >
                    <div className="w-11 h-11 rounded-2xl bg-brand-50 text-brand-800 flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="text-base font-semibold text-ink-primary">{title}</h3>
                    <p className="text-sm text-ink-secondary leading-relaxed">{desc}</p>
                  </Card>
                ))}
              </div>
            </section>

            {/* Verified Customer Ratings (only rendered when real backend review data exists) */}
            {ratedStores.length > 0 && (
              <section className="space-y-4">
                <div>
                  <h2 className="text-xl font-bold text-ink-primary tracking-tight">
                    Top-Rated Local Stores
                  </h2>
                  <p className="text-sm text-ink-muted mt-0.5">
                    Real ratings submitted by verified localEpower shoppers.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {ratedStores.slice(0, 3).map((store) => (
                    <Link key={`rev-${store.id}`} to={`/stores/${store.slug}`}>
                      <Card className="p-5 hover:border-brand-200 transition-colors flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-ink-primary truncate">
                            {store.name}
                          </h3>
                          <p className="text-xs text-ink-muted mt-0.5">
                            {store.review_count} verified review(s)
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 font-bold text-sm shrink-0">
                          <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                          {Number(store.avg_rating).toFixed(1)}
                        </span>
                      </Card>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </CustomerLayout>
  );
}
