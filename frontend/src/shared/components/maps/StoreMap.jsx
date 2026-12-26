import { useEffect } from 'react';
import { MapContainer, TileLayer, useMap } from 'react-leaflet';
import { DEFAULT_CENTER, getTileLayerConfig } from './mapConfig.js';
import StoreMarker from './StoreMarker.jsx';
import CustomerLocation from './CustomerLocation.jsx';

function FitBounds({ points, pointsKey }) {
  const map = useMap();
  useEffect(() => {
    if (!pointsKey || !points || points.length === 0) return;
    if (points.length === 1) {
      map.setView(points[0], 13);
      return;
    }
    map.fitBounds(points, { padding: [36, 36], maxZoom: 15 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, pointsKey]);
  return null;
}

export default function StoreMap({
  stores = [],
  customerLocation = null,
  onSelectStore,
  heightClass = 'h-72 sm:h-80',
}) {
  const tile = getTileLayerConfig();
  const points = [];

  stores.forEach((s) => {
    const lat = Number(s.latitude);
    const lon = Number(s.longitude);
    if (!Number.isNaN(lat) && !Number.isNaN(lon)) points.push([lat, lon]);
  });

  const hasCustomer =
    customerLocation?.lat != null &&
    customerLocation?.lng != null &&
    !Number.isNaN(Number(customerLocation.lat)) &&
    !Number.isNaN(Number(customerLocation.lng));

  if (hasCustomer) {
    points.push([Number(customerLocation.lat), Number(customerLocation.lng)]);
  }

  const center = points[0] || DEFAULT_CENTER;
  const pointsKey = points.map((p) => `${p[0]},${p[1]}`).join('|');

  return (
    <div className={`w-full ${heightClass} rounded-2xl overflow-hidden border border-gray-200 relative z-0`}>
      <MapContainer center={center} zoom={12} className="w-full h-full" scrollWheelZoom={false}>
        <TileLayer url={tile.url} attribution={tile.attribution} maxZoom={tile.maxZoom} />
        <FitBounds points={points} pointsKey={pointsKey} />
        {hasCustomer && (
          <CustomerLocation
            lat={customerLocation.lat}
            lon={customerLocation.lng}
            label={customerLocation.label || 'Your Location'}
            radiusKm={customerLocation.radius_km || null}
          />
        )}
        {stores.map((store) => (
          <StoreMarker key={store.id} store={store} onSelect={onSelectStore} />
        ))}
      </MapContainer>
    </div>
  );
}
