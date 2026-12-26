import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  LocateFixed,
  LogOut,
  MapPin,
  Search,
  ShoppingCart,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext.jsx';
import { useCart } from '../../app/CartContext.jsx';
import { apiClient } from '../../shared/api/client.js';
import { ENDPOINTS } from '../../shared/api/endpoints.js';
import { BrandLogo, Button, Input, Modal } from '../../shared/components/ui/index.js';
import FormField from '../../shared/components/forms/FormField.jsx';
import QuantityStepper from '../../shared/components/commerce/QuantityStepper.jsx';
import { EmptyState, useToast } from '../../shared/components/feedback/index.js';
import NotificationBell from '../../shared/components/feedback/NotificationBell.jsx';
import LocationPicker from '../../shared/components/maps/LocationPicker.jsx';
import { formatCurrency } from '../../shared/utils/format.js';

export default function CustomerLayout({ children }) {
  const { user, isAuthenticated, logout } = useAuth();
  const { cart, drawerOpen, setDrawerOpen, location, setLocation, updateQuantity, removeItem, clearAll } = useCart();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [locModalOpen, setLocModalOpen] = useState(false);
  const [locLabel, setLocLabel] = useState(location.label || '');
  const [locLat, setLocLat] = useState(location.lat ?? '');
  const [locLng, setLocLng] = useState(location.lng ?? '');
  const [locRadius, setLocRadius] = useState(location.radius_km ?? 10);
  const [geoLoading, setGeoLoading] = useState(false);
  const searchRef = useRef(null);

  const openLocationModal = () => {
    setLocLabel(location.label === 'All areas' ? '' : location.label || '');
    setLocLat(location.lat ?? '');
    setLocLng(location.lng ?? '');
    setLocRadius(location.radius_km ?? 10);
    setLocModalOpen(true);
  };

  useEffect(() => {
    const handler = () => openLocationModal();
    window.addEventListener('localepower:open-location', handler);
    return () => window.removeEventListener('localepower:open-location', handler);
  });

  useEffect(() => {
    const timer = setTimeout(async () => {
      if (query.trim().length < 2) {
        setSuggestions([]);
        return;
      }
      try {
        const res = await apiClient.get(
          `${ENDPOINTS.public.productSuggestions}?q=${encodeURIComponent(query.trim())}`,
        );
        setSuggestions(res.data?.data?.items ?? []);
      } catch {
        setSuggestions([]);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const onDocClick = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setShowSuggestions(false);
    navigate(`/search?q=${encodeURIComponent(query.trim())}`);
  };

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      showToast({ message: 'Geolocation is not supported. Enter coordinates manually.', tone: 'info' });
      return;
    }
    setGeoLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocLat(pos.coords.latitude.toFixed(6));
        setLocLng(pos.coords.longitude.toFixed(6));
        setLocLabel('Current Location');
        setGeoLoading(false);
        showToast({ message: 'Location detected. Click Apply to filter nearby stores.', tone: 'success' });
      },
      () => {
        setGeoLoading(false);
        showToast({
          message: 'Location permission denied. You can still browse all stores or enter coordinates manually.',
          tone: 'info',
        });
      },
    );
  };

  const handleApplyLocation = (e) => {
    e.preventDefault();
    if (locLat === '' || locLng === '') {
      setLocation({ label: 'All areas', lat: null, lng: null, radius_km: Number(locRadius) || 10 });
    } else {
      setLocation({
        label: locLabel.trim() || 'Selected area',
        lat: Number(locLat),
        lng: Number(locLng),
        radius_km: Number(locRadius) || 10,
      });
    }
    setLocModalOpen(false);
    showToast({ message: 'Delivery location updated.', tone: 'success' });
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-surface-canvas flex flex-col">
      <header className="bg-white/95 backdrop-blur-md border-b border-gray-200/80 sticky top-0 z-30 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap lg:flex-nowrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 shrink-0">
            <Link to="/" className="inline-flex items-center" aria-label="localEpower home">
              <BrandLogo size="md" />
            </Link>
            <button
              type="button"
              onClick={openLocationModal}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full border border-gray-200 bg-ivory-100 hover:bg-brand-50 hover:border-brand-200 text-xs font-medium text-ink-primary max-w-[165px] transition-colors"
            >
              <MapPin className="w-3.5 h-3.5 text-brand-800 shrink-0" />
              <span className="truncate">{location.label || 'All areas'}</span>
              <ChevronDown className="w-3.5 h-3.5 text-ink-muted shrink-0" />
            </button>
          </div>

          <div ref={searchRef} className="relative w-full lg:flex-1 lg:max-w-xl order-3 lg:order-2">
            <form onSubmit={handleSearchSubmit}>
              <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onFocus={() => setShowSuggestions(true)}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setShowSuggestions(true);
                }}
                placeholder="Search groceries, dairy, fresh produce, stores..."
                className="w-full h-10 pl-10 pr-4 rounded-xl bg-ivory-100 border border-gray-200/80 focus:bg-white focus:border-brand-800 focus:outline-none text-sm transition-colors"
              />
            </form>
            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute left-0 right-0 mt-1.5 bg-white border border-gray-200 rounded-xl shadow-elevated overflow-hidden z-40">
                {suggestions.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setShowSuggestions(false);
                      navigate(`/products/${item.id}`);
                    }}
                    className="w-full px-4 py-2.5 text-left hover:bg-brand-50 flex items-center justify-between gap-3 border-b last:border-b-0 border-gray-100"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink-primary truncate">{item.name}</p>
                      <p className="text-xs text-ink-muted truncate">{item.store_name}</p>
                    </div>
                    <span className="text-xs font-semibold text-brand-800 tabular-nums shrink-0">
                      {formatCurrency(item.price)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 order-2 lg:order-3 shrink-0">
            {isAuthenticated && user?.role === 'CUSTOMER' ? (
              <>
                <NotificationBell />
                <Link
                  to="/orders"
                  className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-sm font-medium text-ink-secondary hover:bg-ivory-200 hover:text-ink-primary transition-colors"
                >
                  Orders
                </Link>
                <Link
                  to="/account"
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-sm font-medium text-ink-secondary hover:bg-ivory-200 hover:text-ink-primary transition-colors"
                >
                  <User className="w-4 h-4" />
                  <span className="hidden sm:inline">Account</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg bg-brand-800 text-white hover:bg-brand-700 text-sm font-medium transition-colors shadow-sm"
                >
                  <ShoppingCart className="w-4 h-4" />
                  <span className="tabular-nums">{cart.item_count || 0}</span>
                  {cart.item_count > 0 && (
                    <span className="hidden sm:inline text-xs text-green-100 tabular-nums">
                      · {formatCurrency(cart.subtotal)}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Sign out"
                  className="p-2 rounded-lg text-ink-muted hover:text-ink-primary hover:bg-ivory-200 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="outline" size="sm">Sign In</Button>
                </Link>
                <Link to="/register">
                  <Button size="sm">Join</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="bg-navy-surface text-white mt-16 border-t border-navy-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <div className="space-y-3">
            <Link to="/" className="inline-flex items-center">
              <BrandLogo tone="light" size="md" showSubtitle />
            </Link>
            <p className="text-xs text-green-100/80 leading-relaxed max-w-xs">
              Connecting households with trusted neighborhood stores and fast, accountable local
              delivery.
            </p>
          </div>
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-green-200 mb-3">
              Marketplace
            </h3>
            <ul className="space-y-2 text-sm text-green-50/90">
              <li><Link to="/" className="hover:text-white transition-colors">Browse Storefront</Link></li>
              <li><Link to="/search" className="hover:text-white transition-colors">Search Products</Link></li>
              <li><Link to="/orders" className="hover:text-white transition-colors">Track Orders</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-green-200 mb-3">
              Partner with us
            </h3>
            <ul className="space-y-2 text-sm text-green-50/90">
              <li><Link to="/register" className="hover:text-white transition-colors">Become a Vendor</Link></li>
              <li><Link to="/register" className="hover:text-white transition-colors">Deliver with localEpower</Link></li>
              <li><Link to="/login" className="hover:text-white transition-colors">Partner Sign In</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-green-200 mb-3">
              Platform
            </h3>
            <ul className="space-y-2 text-sm text-green-50/90">
              <li><Link to="/status" className="hover:text-white transition-colors">System Status</Link></li>
              <li><Link to="/account" className="hover:text-white transition-colors">Account &amp; Addresses</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-green-100/75">
            <span>© {new Date().getFullYear()} localEpower. All rights reserved.</span>
            <span>Fresh neighborhood groceries · Verified local vendors · Smart delivery</span>
          </div>
        </div>
      </footer>

      {/* Cart Slide-over Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={() => setDrawerOpen(false)}>
          <div
            className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 h-16 border-b border-gray-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-ink-primary">Your Cart</h2>
                {cart.store_name && (
                  <p className="text-xs text-ink-muted">From {cart.store_name}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close cart"
                className="p-2 rounded-lg text-ink-muted hover:bg-gray-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {cart.items.length === 0 ? (
                <EmptyState
                  icon={ShoppingCart}
                  title="Your cart is empty"
                  description="Browse nearby stores and add fresh essentials to get started."
                  actionLabel="Browse Stores"
                  onAction={() => {
                    setDrawerOpen(false);
                    navigate('/');
                  }}
                />
              ) : (
                <div className="space-y-3">
                  {cart.items.map((item) => (
                    <div key={item.id} className="flex items-center gap-3 p-3 rounded-xl border border-gray-200">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-ink-primary truncate">{item.product_name}</p>
                        <p className="text-xs text-ink-muted">{item.unit} · {formatCurrency(item.unit_price)}</p>
                      </div>
                      <QuantityStepper
                        value={item.quantity}
                        max={item.available_quantity}
                        onChange={(qty) => updateQuantity(item.id, qty)}
                      />
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        aria-label={`Remove ${item.product_name}`}
                        className="p-1.5 text-ink-muted hover:text-red-700"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                  <div className="flex justify-end pt-2">
                    <button
                      type="button"
                      onClick={clearAll}
                      className="text-xs font-medium text-red-700 hover:underline"
                    >
                      Clear cart
                    </button>
                  </div>
                </div>
              )}
            </div>

            {cart.items.length > 0 && (
              <div className="p-5 border-t border-gray-200 space-y-3 bg-surface-canvas">
                <div className="flex justify-between text-sm">
                  <span className="text-ink-secondary">Subtotal</span>
                  <span className="font-semibold tabular-nums">{formatCurrency(cart.subtotal)}</span>
                </div>
                <div className="flex justify-between text-xs text-ink-muted">
                  <span>Estimated Tax</span>
                  <span className="tabular-nums">{formatCurrency(cart.tax_amount)}</span>
                </div>
                <Link to="/cart" onClick={() => setDrawerOpen(false)} className="block">
                  <Button className="w-full" size="lg">
                    View Full Cart
                  </Button>
                </Link>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Location Selector Modal (Geoapify + Leaflet) */}
      <Modal
        open={locModalOpen}
        onClose={() => setLocModalOpen(false)}
        title="Select Delivery Location"
        description="Search an address, click the map, or enter coordinates manually."
        className="max-w-xl"
      >
        <form onSubmit={handleApplyLocation} className="space-y-4">
          <LocationPicker
            lat={locLat}
            lon={locLng}
            heightClass="h-48"
            onChange={({ lat, lon, address }) => {
              setLocLat(String(lat));
              setLocLng(String(lon));
              if (address?.city || address?.formatted) {
                setLocLabel(address.city || address.address_line1 || address.formatted);
              }
            }}
          />

          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={handleDetectLocation}
            loading={geoLoading}
          >
            <LocateFixed className="w-4 h-4 mr-2 text-brand-800" />
            Use Current GPS Location
          </Button>

          <FormField id="loc-label" label="Area label">
            <Input
              id="loc-label"
              placeholder="e.g. Indiranagar, Bengaluru"
              value={locLabel}
              onChange={(e) => setLocLabel(e.target.value)}
            />
          </FormField>

          <div className="grid grid-cols-2 gap-3">
            <FormField id="loc-lat" label="Latitude">
              <Input
                id="loc-lat"
                type="number"
                step="0.000001"
                placeholder="12.9716"
                value={locLat}
                onChange={(e) => setLocLat(e.target.value)}
              />
            </FormField>
            <FormField id="loc-lng" label="Longitude">
              <Input
                id="loc-lng"
                type="number"
                step="0.000001"
                placeholder="77.5946"
                value={locLng}
                onChange={(e) => setLocLng(e.target.value)}
              />
            </FormField>
          </div>

          <FormField id="loc-radius" label="Search radius (km)">
            <Input
              id="loc-radius"
              type="number"
              min="1"
              max="50"
              value={locRadius}
              onChange={(e) => setLocRadius(e.target.value)}
            />
          </FormField>

          <div className="flex justify-between gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setLocLabel('');
                setLocLat('');
                setLocLng('');
                setLocation({ label: 'All areas', lat: null, lng: null, radius_km: 10 });
                setLocModalOpen(false);
              }}
            >
              Show All Stores
            </Button>
            <Button type="submit" size="sm">Apply Location</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
