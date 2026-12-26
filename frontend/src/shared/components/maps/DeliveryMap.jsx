import { useEffect } from 'react';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import {
  CUSTOMER_ICON,
  DEFAULT_CENTER,
  RIDER_ICON,
  STORE_ICON,
  getTileLayerConfig,
} from './mapConfig.js';
import { RouteLine } from './RouteDisplay.jsx';

function FitDeliveryBounds({ points, pointsKey }) {
  const map = useMap();
  useEffect(() => {
    if (!pointsKey || !points || points.length === 0) return;
    if (points.length === 1) {
      map.setView(points[0], 14);
      return;
    }
    map.fitBounds(points, { padding: [36, 36], maxZoom: 16 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, pointsKey]);
  return null;
}

export default function DeliveryMap({
  storePoint = null,
  customerPoint = null,
  riderPoint = null,
  route = null,
  heightClass = 'h-64 sm:h-72',
}) {
  const tile = getTileLayerConfig();
  const points = [];

  const toPair = (pt) => {
    if (!pt || pt.lat == null || pt.lon == null) return null;
    const lat = Number(pt.lat);
    const lon = Number(pt.lon);
    if (Number.isNaN(lat) || Number.isNaN(lon)) return null;
    return [lat, lon];
  };

  const storePos = toPair(storePoint);
  const custPos = toPair(customerPoint);
  const riderPos = toPair(riderPoint);

  if (storePos) points.push(storePos);
  if (custPos) points.push(custPos);
  if (riderPos) points.push(riderPos);

  const center = points[0] || DEFAULT_CENTER;
  const pointsKey = points.map((p) => `${p[0]},${p[1]}`).join('|');

  return (
    <div className={`w-full ${heightClass} rounded-2xl overflow-hidden border border-gray-200 relative z-0`}>
      <MapContainer center={center} zoom={13} className="w-full h-full">
        <TileLayer url={tile.url} attribution={tile.attribution} maxZoom={tile.maxZoom} />
        <FitDeliveryBounds points={points} pointsKey={pointsKey} />
        <RouteLine route={route} />
        {storePos && (
          <Marker position={storePos} icon={STORE_ICON}>
            <Popup>
              <div className="text-xs">
                <p className="font-bold text-gray-900">Pickup: {storePoint.label || 'Store'}</p>
              </div>
            </Popup>
          </Marker>
        )}
        {custPos && (
          <Marker position={custPos} icon={CUSTOMER_ICON}>
            <Popup>
              <div className="text-xs">
                <p className="font-bold text-gray-900">Dropoff: {customerPoint.label || 'Customer'}</p>
              </div>
            </Popup>
          </Marker>
        )}
        {riderPos && (
          <Marker position={riderPos} icon={RIDER_ICON}>
            <Popup>
              <div className="text-xs">
                <p className="font-bold text-gray-900">Rider (last reported)</p>
                {riderPoint.recorded_at && (
                  <p className="text-gray-600 mt-0.5">{riderPoint.recorded_at}</p>
                )}
              </div>
            </Popup>
          </Marker>
        )}
      </MapContainer>
    </div>
  );
}
