import { Marker, Popup } from 'react-leaflet';
import { Link } from 'react-router-dom';
import { STORE_CLOSED_ICON, STORE_ICON } from './mapConfig.js';

export default function StoreMarker({ store, onSelect }) {
  const lat = Number(store.latitude);
  const lon = Number(store.longitude);
  if (Number.isNaN(lat) || Number.isNaN(lon)) return null;

  return (
    <Marker
      position={[lat, lon]}
      icon={store.is_open ? STORE_ICON : STORE_CLOSED_ICON}
      eventHandlers={{
        click: () => onSelect?.(store),
      }}
    >
      <Popup>
        <div className="min-w-[180px] space-y-1">
          <p className="font-bold text-sm text-gray-900">{store.name}</p>
          <p className="text-xs text-gray-600">{store.category_name || 'Neighborhood Store'}</p>
          <p className="text-xs font-medium text-green-800">
            {store.is_open ? 'Open Now' : 'Closed'}
            {store.distance_km != null ? ` · ${store.distance_km} km away` : ''}
          </p>
          {store.slug && (
            <Link
              to={`/stores/${store.slug}`}
              className="inline-block text-xs font-semibold text-green-800 underline pt-1"
            >
              View Store →
            </Link>
          )}
        </div>
      </Popup>
    </Marker>
  );
}
