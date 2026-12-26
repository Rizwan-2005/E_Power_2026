import { useCallback, useEffect, useState } from 'react';
import {
  Bike,
  CheckCircle2,
  Clock,
  History,
  LocateFixed,
  MapPin,
  Navigation,
  User,
  Wallet,
} from 'lucide-react';
import PortalHeader from '../shared/PortalHeader.jsx';
import { Badge, Button, Card, ConfirmDialog } from '../../shared/components/ui/index.js';
import { EmptyState, ErrorState, LoadingSpinner, useToast } from '../../shared/components/feedback/index.js';
import { apiClient } from '../../shared/api/client.js';
import { ENDPOINTS } from '../../shared/api/endpoints.js';
import { DeliveryMap, RouteDisplay, osmDirectionsUrl } from '../../shared/components/maps/index.js';
import { formatCurrency, formatDateTime } from '../../shared/utils/format.js';
import { cn } from '../../shared/utils/cn.js';

const LOCATION_REFRESH_MS =
  Math.max(5, Number(import.meta.env.VITE_LOCATION_REFRESH_SECONDS || 20)) * 1000;

function mapsUrl(snapshot) {
  const label = [snapshot?.address_line || snapshot?.line1, snapshot?.city, snapshot?.postal_code]
    .filter(Boolean)
    .join(', ');
  return osmDirectionsUrl(snapshot?.latitude, snapshot?.longitude, label);
}

export default function DeliveryDashboardPage() {
  const { showToast } = useToast();
  const [tab, setTab] = useState('home');
  const [profile, setProfile] = useState(null);
  const [assigned, setAssigned] = useState([]);
  const [history, setHistory] = useState([]);
  const [earnings, setEarnings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [failTarget, setFailTarget] = useState(null);
  const [routesById, setRoutesById] = useState({});
  const [routeErrors, setRouteErrors] = useState({});
  const [routeLoadingId, setRouteLoadingId] = useState('');

  const loadDeliveryRoute = async (deliveryId) => {
    setRouteLoadingId(deliveryId);
    setRouteErrors((prev) => ({ ...prev, [deliveryId]: '' }));
    try {
      const res = await apiClient.get(ENDPOINTS.location.deliveryRoute(deliveryId));
      setRoutesById((prev) => ({ ...prev, [deliveryId]: res.data?.data?.route ?? null }));
    } catch (err) {
      setRouteErrors((prev) => ({
        ...prev,
        [deliveryId]: err.message || 'Could not calculate route.',
      }));
    } finally {
      setRouteLoadingId('');
    }
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [pRes, aRes, hRes, eRes] = await Promise.all([
        apiClient.get(ENDPOINTS.delivery.profile),
        apiClient.get(ENDPOINTS.delivery.assigned),
        apiClient.get(ENDPOINTS.delivery.history),
        apiClient.get(ENDPOINTS.delivery.earnings),
      ]);
      setProfile(pRes.data?.data?.profile ?? null);
      setAssigned(aRes.data?.data?.items ?? []);
      setHistory(hRes.data?.data?.items ?? []);
      setEarnings(eRes.data?.data ?? null);
    } catch (err) {
      setError(err.message || 'Unable to load delivery console.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Configurable periodic GPS update ONLY while online & explicitly consented
  useEffect(() => {
    if (!profile?.is_online || !profile?.location_consent || !navigator.geolocation) {
      return undefined;
    }
    const timer = setInterval(() => {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          try {
            await apiClient.post(ENDPOINTS.delivery.locationPing, {
              latitude: pos.coords.latitude.toFixed(6),
              longitude: pos.coords.longitude.toFixed(6),
              accuracy_m: pos.coords.accuracy,
            });
          } catch {
            // Silent retry on next interval
          }
        },
        () => {},
      );
    }, LOCATION_REFRESH_MS);
    return () => clearInterval(timer);
  }, [profile?.is_online, profile?.location_consent]);

  const toggleOnline = async () => {
    try {
      const res = await apiClient.patch(ENDPOINTS.delivery.availability, {
        is_online: !profile?.is_online,
      });
      setProfile(res.data.data.profile);
      showToast({ message: res.data.message, tone: 'success' });
    } catch (err) {
      showToast({ message: err.message || 'Could not update availability.', tone: 'error' });
    }
  };

  const toggleLocationConsent = async () => {
    const next = !profile?.location_consent;
    try {
      const res = await apiClient.patch(ENDPOINTS.delivery.locationConsent, {
        location_consent: next,
      });
      setProfile(res.data.data.profile);
      if (next && navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          async (pos) => {
            await apiClient.post(ENDPOINTS.delivery.locationPing, {
              latitude: pos.coords.latitude.toFixed(6),
              longitude: pos.coords.longitude.toFixed(6),
              accuracy_m: pos.coords.accuracy,
            });
            showToast({ message: 'Live location shared with active deliveries.', tone: 'success' });
            await loadAll();
          },
          () => {
            showToast({
              message: 'Location permission denied — manual status updates remain available.',
              tone: 'info',
            });
          },
        );
      } else {
        showToast({ message: next ? 'Location sharing enabled.' : 'Location sharing turned off.', tone: 'info' });
      }
    } catch (err) {
      showToast({ message: err.message || 'Could not update consent.', tone: 'error' });
    }
  };

  const progress = async (deliveryId, endpoint, payload = {}, msg = 'Status updated.') => {
    setBusyId(deliveryId);
    try {
      await apiClient.post(endpoint, payload);
      showToast({ message: msg, tone: 'success' });
      setFailTarget(null);
      await loadAll();
    } catch (err) {
      showToast({ message: err.message || 'Could not update delivery status.', tone: 'error' });
    } finally {
      setBusyId('');
    }
  };

  const nextStepFor = (delivery) => {
    if (delivery.status === 'ASSIGNED') {
      return {
        label: 'Confirm Pickup',
        url: ENDPOINTS.delivery.pickup(delivery.id),
        msg: 'Pickup confirmed.',
      };
    }
    if (delivery.status === 'PICKED_UP') {
      return {
        label: 'Start Delivery',
        url: ENDPOINTS.delivery.outForDelivery(delivery.id),
        msg: 'Marked out for delivery.',
      };
    }
    if (delivery.status === 'OUT_FOR_DELIVERY') {
      return {
        label: 'Mark Delivered',
        url: ENDPOINTS.delivery.complete(delivery.id),
        msg: 'Delivery completed!',
      };
    }
    return null;
  };

  return (
    <div className="min-h-screen bg-surface-canvas pb-20">
      <PortalHeader portalLabel="Rider" badgeTone="info" />

      <main className="max-w-lg mx-auto px-4 py-5 space-y-4">
        {loading ? (
          <LoadingSpinner label="Loading delivery console..." />
        ) : error ? (
          <Card className="p-6"><ErrorState message={error} onRetry={loadAll} /></Card>
        ) : tab === 'home' ? (
          <>
            {/* Availability & GPS Consent */}
            <Card className="p-4 flex items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-ink-primary text-sm">
                  {profile?.is_online ? 'Online & Ready' : 'Offline'}
                </p>
                <p className="text-xs text-ink-muted">
                  {profile?.is_online
                    ? 'Receiving delivery assignments near you'
                    : 'Go online to receive pickups'}
                </p>
              </div>
              <Button
                size="sm"
                variant={profile?.is_online ? 'danger' : 'primary'}
                onClick={toggleOnline}
              >
                {profile?.is_online ? 'Go Offline' : 'Go Online'}
              </Button>
            </Card>

            <Card className="p-4 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <LocateFixed className="w-4 h-4 text-brand-800 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-ink-primary">GPS Location Sharing</p>
                  <p className="text-[11px] text-ink-muted">
                    {profile?.location_consent
                      ? profile.last_location_at
                        ? `Active · Last updated ${formatDateTime(profile.last_location_at)}`
                        : 'Enabled — waiting for GPS coordinate update'
                      : 'Off — manual status timeline mode'}
                  </p>
                </div>
              </div>
              <Button size="sm" variant="outline" onClick={toggleLocationConsent}>
                {profile?.location_consent ? 'Disable' : 'Enable'}
              </Button>
            </Card>

            <div className="grid grid-cols-2 gap-3">
              <Card className="p-4">
                <p className="text-[11px] font-medium text-ink-muted">Today&apos;s Earnings</p>
                <p className="text-xl font-bold text-brand-800 tabular-nums mt-0.5">
                  {formatCurrency(earnings?.today_earnings || 0)}
                </p>
              </Card>
              <Card className="p-4">
                <p className="text-[11px] font-medium text-ink-muted">Completed Today</p>
                <p className="text-xl font-bold text-ink-primary tabular-nums mt-0.5">
                  {earnings?.today_deliveries ?? 0}
                </p>
              </Card>
            </div>

            {assigned.length === 0 ? (
              <Card className="p-6">
                <EmptyState
                  icon={Bike}
                  title="No active deliveries"
                  description="Stay online and assigned pickups will appear here."
                />
              </Card>
            ) : (
              assigned.map((delivery) => {
                const action = nextStepFor(delivery);
                const navDest =
                  delivery.status === 'ASSIGNED'
                    ? delivery.pickup_address_snapshot
                    : delivery.dropoff_address_snapshot;
                return (
                  <Card key={delivery.id} className="p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-sm text-ink-primary">
                          {delivery.order_number}
                        </span>
                        <p className="text-xs text-ink-muted">
                          {delivery.distance_km} km · Earn {formatCurrency(delivery.partner_earning)}
                        </p>
                      </div>
                      <Badge tone="info">{delivery.status.replaceAll('_', ' ')}</Badge>
                    </div>

                    <div className="space-y-3 text-xs border-y border-gray-100 py-3">
                      <div className="flex items-start gap-2">
                        <MapPin className="w-4 h-4 text-brand-800 mt-0.5 shrink-0" />
                        <div>
                          <p className="font-semibold text-ink-primary">
                            Pickup: {delivery.pickup_address_snapshot?.name}
                          </p>
                          <p className="text-ink-secondary">
                            {delivery.pickup_address_snapshot?.address_line}, {delivery.pickup_address_snapshot?.city}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-blue-700 mt-0.5 shrink-0" />
                        <div>
                          <p className="font-semibold text-ink-primary">
                            Dropoff: {delivery.dropoff_address_snapshot?.recipient_name}
                          </p>
                          <p className="text-ink-secondary">
                            {delivery.dropoff_address_snapshot?.line1}, {delivery.dropoff_address_snapshot?.city}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-ink-muted">Pickup → Dropoff Map</span>
                        {!routesById[delivery.id] && (
                          <button
                            type="button"
                            onClick={() => loadDeliveryRoute(delivery.id)}
                            disabled={routeLoadingId === delivery.id}
                            className="text-[11px] font-semibold text-brand-800 hover:underline"
                          >
                            {routeLoadingId === delivery.id ? 'Calculating...' : 'Show Route'}
                          </button>
                        )}
                      </div>
                      <RouteDisplay
                        route={routesById[delivery.id]}
                        loading={routeLoadingId === delivery.id}
                        error={routeErrors[delivery.id]}
                        onRetry={() => loadDeliveryRoute(delivery.id)}
                      />
                      <DeliveryMap
                        storePoint={
                          delivery.pickup_address_snapshot?.latitude
                            ? {
                                lat: delivery.pickup_address_snapshot.latitude,
                                lon: delivery.pickup_address_snapshot.longitude,
                                label: delivery.pickup_address_snapshot.name,
                              }
                            : null
                        }
                        customerPoint={
                          delivery.dropoff_address_snapshot?.latitude
                            ? {
                                lat: delivery.dropoff_address_snapshot.latitude,
                                lon: delivery.dropoff_address_snapshot.longitude,
                                label: delivery.dropoff_address_snapshot.recipient_name,
                              }
                            : null
                        }
                        riderPoint={
                          delivery.latest_location
                            ? {
                                lat: delivery.latest_location.latitude,
                                lon: delivery.latest_location.longitude,
                                recorded_at: formatDateTime(delivery.latest_location.recorded_at),
                              }
                            : null
                        }
                        route={routesById[delivery.id]}
                        heightClass="h-44"
                      />
                    </div>

                    <div className="flex gap-2">
                      <a
                        href={mapsUrl(navDest)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center justify-center h-11 px-4 rounded-xl border border-gray-300 bg-white text-sm font-medium text-ink-primary hover:bg-gray-50"
                      >
                        <Navigation className="w-4 h-4 mr-1.5 text-brand-800" />
                        Navigate
                      </a>
                      {action && (
                        <Button
                          size="lg"
                          className="flex-1 h-11"
                          loading={busyId === delivery.id}
                          onClick={() => progress(delivery.id, action.url, {}, action.msg)}
                        >
                          {action.label}
                        </Button>
                      )}
                    </div>

                    {delivery.status === 'OUT_FOR_DELIVERY' && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="w-full text-red-700 hover:bg-red-50"
                        onClick={() => setFailTarget(delivery)}
                      >
                        Report Failed Delivery
                      </Button>
                    )}
                  </Card>
                );
              })
            )}
          </>
        ) : tab === 'history' ? (
          history.length === 0 ? (
            <Card className="p-6">
              <EmptyState icon={Clock} title="No completed deliveries yet" description="Your finished trips will show here." />
            </Card>
          ) : (
            <div className="space-y-3">
              {history.map((item) => (
                <Card key={item.id} className="p-4 flex items-center justify-between">
                  <div>
                    <p className="font-mono text-sm font-semibold">{item.order_number}</p>
                    <p className="text-xs text-ink-muted">{formatDateTime(item.delivered_at || item.created_at)}</p>
                  </div>
                  <div className="text-right">
                    <Badge tone={item.status === 'DELIVERED' ? 'success' : 'danger'}>{item.status}</Badge>
                    <p className="text-sm font-bold tabular-nums mt-1">{formatCurrency(item.partner_earning)}</p>
                  </div>
                </Card>
              ))}
            </div>
          )
        ) : tab === 'earnings' ? (
          <Card className="p-6 space-y-4">
            <h2 className="text-lg font-bold text-ink-primary">Earnings Summary</h2>
            <div className="grid grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-brand-50 border border-brand-200">
                <p className="text-xs text-brand-900">Total Earned</p>
                <p className="text-2xl font-bold text-brand-900 tabular-nums mt-1">
                  {formatCurrency(earnings?.total_earnings || 0)}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-surface-canvas border border-gray-200">
                <p className="text-xs text-ink-muted">Total Deliveries</p>
                <p className="text-2xl font-bold text-ink-primary tabular-nums mt-1">
                  {earnings?.total_deliveries ?? 0}
                </p>
              </div>
            </div>
          </Card>
        ) : (
          <Card className="p-6 space-y-3 text-sm">
            <h2 className="text-lg font-bold text-ink-primary">Rider Profile</h2>
            <p><span className="text-ink-muted">Name:</span> <strong>{profile?.user_full_name}</strong></p>
            <p><span className="text-ink-muted">Email:</span> {profile?.user_email}</p>
            <p><span className="text-ink-muted">Vehicle:</span> {profile?.vehicle_type} {profile?.vehicle_number ? `(${profile.vehicle_number})` : ''}</p>
            <p><span className="text-ink-muted">Status:</span> <Badge tone="success">{profile?.verification_status}</Badge></p>
          </Card>
        )}
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="fixed bottom-0 inset-x-0 bg-white border-t border-gray-200 z-30">
        <div className="max-w-lg mx-auto grid grid-cols-4 h-16">
          {[
            { key: 'home', label: 'Home', Icon: Bike },
            { key: 'history', label: 'History', Icon: History },
            { key: 'earnings', label: 'Earnings', Icon: Wallet },
            { key: 'profile', label: 'Profile', Icon: User },
          ].map(({ key, label, Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={cn(
                'flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors',
                tab === key ? 'text-brand-800' : 'text-ink-muted hover:text-ink-primary',
              )}
            >
              <Icon className="w-5 h-5" strokeWidth={tab === key ? 2.25 : 1.75} />
              {label}
            </button>
          ))}
        </div>
      </nav>

      <ConfirmDialog
        open={Boolean(failTarget)}
        onClose={() => setFailTarget(null)}
        onConfirm={(reason) =>
          progress(failTarget.id, ENDPOINTS.delivery.fail(failTarget.id), { reason }, 'Delivery marked failed.')
        }
        title={`Report failed delivery for ${failTarget?.order_number}?`}
        description="Provide a clear reason so operations can re-dispatch or return the order."
        confirmLabel="Mark Failed"
        requireReason
        loading={Boolean(busyId)}
      />
    </div>
  );
}
