import L from 'leaflet';

const GEOAPIFY_TILE_KEY = (import.meta.env.VITE_GEOAPIFY_TILE_KEY || '').trim();

export const DEFAULT_CENTER = [12.9716, 77.5946]; // Bengaluru fallback

export function getTileLayerConfig() {
  const hasGeoapifyKey =
    Boolean(GEOAPIFY_TILE_KEY) && GEOAPIFY_TILE_KEY !== 'your_geoapify_api_key';

  if (hasGeoapifyKey) {
    const isRetina = typeof window !== 'undefined' && window.devicePixelRatio > 1;
    const suffix = isRetina ? '@2x' : '';
    return {
      url: `https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}${suffix}.png?apiKey=${encodeURIComponent(GEOAPIFY_TILE_KEY)}`,
      attribution:
        'Powered by <a href="https://www.geoapify.com/" target="_blank" rel="noreferrer">Geoapify</a> | <a href="https://openmaptiles.org/" rel="nofollow noreferrer" target="_blank">&copy; OpenMapTiles</a> <a href="https://www.openstreetmap.org/copyright" rel="nofollow noreferrer" target="_blank">&copy; OpenStreetMap</a> contributors',
      maxZoom: 20,
      provider: 'geoapify',
    };
  }

  return {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
    maxZoom: 19,
    provider: 'osm',
  };
}

function pinIcon(color, label) {
  return L.divIcon({
    className: 'hyperlocal-map-pin',
    html: `<div style="display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9999px;background:${color};color:#fff;font-weight:700;font-size:12px;border:2.5px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,0.28);">${label}</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -14],
  });
}

export const STORE_ICON = pinIcon('#0F5132', 'S');
export const STORE_CLOSED_ICON = pinIcon('#6B7280', 'S');
export const CUSTOMER_ICON = pinIcon('#1D4ED8', 'H');
export const RIDER_ICON = pinIcon('#D97706', 'R');

export function osmDirectionsUrl(destLat, destLon, label = '') {
  if (destLat != null && destLon != null) {
    return `https://www.openstreetmap.org/directions?to=${encodeURIComponent(`${destLat},${destLon}`)}`;
  }
  return `https://www.openstreetmap.org/search?query=${encodeURIComponent(label)}`;
}
