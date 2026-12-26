import { Circle, Marker, Popup } from 'react-leaflet';
import { CUSTOMER_ICON } from './mapConfig.js';

export default function CustomerLocation({ lat, lon, label = 'Delivery Location', radiusKm = null }) {
  const nLat = Number(lat);
  const nLon = Number(lon);
  if (lat == null || lon == null || Number.isNaN(nLat) || Number.isNaN(nLon)) return null;

  return (
    <>
      <Marker position={[nLat, nLon]} icon={CUSTOMER_ICON}>
        <Popup>
          <div className="text-xs">
            <p className="font-bold text-gray-900">{label}</p>
            <p className="text-gray-600 mt-0.5">
              {nLat.toFixed(5)}, {nLon.toFixed(5)}
            </p>
          </div>
        </Popup>
      </Marker>
      {radiusKm && Number(radiusKm) > 0 && (
        <Circle
          center={[nLat, nLon]}
          radius={Number(radiusKm) * 1000}
          pathOptions={{ color: '#0F5132', fillColor: '#DCFCE7', fillOpacity: 0.2, weight: 1.5 }}
        />
      )}
    </>
  );
}
