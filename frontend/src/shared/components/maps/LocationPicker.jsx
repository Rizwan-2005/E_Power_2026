import { useEffect, useState } from 'react';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { Loader2, LocateFixed } from 'lucide-react';
import { CUSTOMER_ICON, DEFAULT_CENTER, getTileLayerConfig } from './mapConfig.js';
import LocationSearch from './LocationSearch.jsx';
import { apiClient } from '../../api/client.js';
import { ENDPOINTS } from '../../api/endpoints.js';
import Button from '../ui/Button.jsx';

function MapClickHandler({ onPick }) {
  useMapEvents({
    click(event) {
      onPick(event.latlng.lat, event.latlng.lng);
    },
  });
  return null;
}

function Recenter({ lat, lon }) {
  const map = useMap();
  useEffect(() => {
    if (lat != null && lon != null && !Number.isNaN(Number(lat)) && !Number.isNaN(Number(lon))) {
      map.setView([Number(lat), Number(lon)], 15);
    }
  }, [map, lat, lon]);
  return null;
}

export default function LocationPicker({
  lat,
  lon,
  onChange,
  showSearch = true,
  heightClass = 'h-56',
}) {
  const tile = getTileLayerConfig();
  const [reverseLoading, setReverseLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [geoLoading, setGeoLoading] = useState(false);

  const hasCoords =
    lat !== '' && lon !== '' && lat != null && lon != null && !Number.isNaN(Number(lat)) && !Number.isNaN(Number(lon));
  const center = hasCoords ? [Number(lat), Number(lon)] : DEFAULT_CENTER;

  const handleCoordinatePick = async (pickedLat, pickedLon) => {
    const fixedLat = Number(pickedLat.toFixed(6));
    const fixedLon = Number(pickedLon.toFixed(6));
    onChange?.({ lat: fixedLat, lon: fixedLon, address: null });
    setReverseLoading(true);
    setStatusMessage('');
    try {
      const res = await apiClient.get(
        `${ENDPOINTS.location.reverseGeocode}?lat=${fixedLat}&lon=${fixedLon}`,
      );
      const addr = res.data?.data?.location || null;
      if (addr) {
        onChange?.({ lat: fixedLat, lon: fixedLon, address: addr });
        setStatusMessage(addr.formatted || '');
      }
    } catch {
      setStatusMessage('Coordinates saved. You can enter the street address manually.');
    } finally {
      setReverseLoading(false);
    }
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setStatusMessage('Browser geolocation unavailable. Click the map or search an address.');
      return;
    }
    setGeoLoading(true);
    setStatusMessage('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoLoading(false);
        handleCoordinatePick(pos.coords.latitude, pos.coords.longitude);
      },
      () => {
        setGeoLoading(false);
        setStatusMessage('Location permission denied. Search an address or click the map instead.');
      },
    );
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-col sm:flex-row gap-2">
        {showSearch && (
          <LocationSearch
            className="flex-1"
            onSelect={(place) => {
              onChange?.({ lat: Number(place.lat), lon: Number(place.lon), address: place });
              setStatusMessage(place.formatted || '');
            }}
          />
        )}
        <Button type="button" variant="outline" size="sm" onClick={handleUseGps} loading={geoLoading} className="h-10 shrink-0">
          <LocateFixed className="w-4 h-4 mr-1.5 text-brand-800" />
          Use GPS
        </Button>
      </div>

      <div className={`w-full ${heightClass} rounded-xl overflow-hidden border border-gray-200 relative z-0`}>
        <MapContainer center={center} zoom={hasCoords ? 15 : 12} className="w-full h-full">
          <TileLayer url={tile.url} attribution={tile.attribution} maxZoom={tile.maxZoom} />
          <MapClickHandler onPick={handleCoordinatePick} />
          <Recenter lat={hasCoords ? Number(lat) : null} lon={hasCoords ? Number(lon) : null} />
          {hasCoords && <Marker position={[Number(lat), Number(lon)]} icon={CUSTOMER_ICON} />}
        </MapContainer>
      </div>

      <div className="flex items-center justify-between text-xs text-ink-muted min-h-[18px]">
        <span className="truncate flex items-center gap-1.5">
          {reverseLoading && <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-800" />}
          {statusMessage || 'Click anywhere on the map or search above to pick a location.'}
        </span>
      </div>
    </div>
  );
}
