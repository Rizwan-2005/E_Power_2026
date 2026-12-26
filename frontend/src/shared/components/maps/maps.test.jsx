import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import RouteDisplay from './RouteDisplay.jsx';
import LocationSearch from './LocationSearch.jsx';
import StoreMap from './StoreMap.jsx';
import DeliveryMap from './DeliveryMap.jsx';
import { getTileLayerConfig, osmDirectionsUrl } from './mapConfig.js';
import { apiClient } from '../../api/client.js';

vi.mock('../../api/client.js', () => ({
  apiClient: {
    get: vi.fn(),
  },
}));

describe('Geoapify + Leaflet map components', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('builds OpenStreetMap fallback tile config and proper attribution', () => {
    const cfg = getTileLayerConfig();
    expect(cfg.attribution).toMatch(/OpenStreetMap/i);
    expect(osmDirectionsUrl(12.9716, 77.5946)).toContain('openstreetmap.org/directions');
  });

  it('renders StoreMap and DeliveryMap containers cleanly', () => {
    const { container } = render(
      <MemoryRouter>
        <StoreMap
          stores={[
            {
              id: 's-1',
              name: 'Green Valley',
              slug: 'green-valley',
              latitude: '12.9716',
              longitude: '77.6412',
              is_open: true,
              distance_km: 1.2,
            },
          ]}
          customerLocation={{ lat: 12.975, lng: 77.638, radius_km: 5, label: 'Home' }}
        />
        <DeliveryMap
          storePoint={{ lat: 12.9716, lon: 77.6412, label: 'Store' }}
          customerPoint={{ lat: 12.978, lon: 77.64, label: 'Customer' }}
          riderPoint={{ lat: 12.975, lon: 77.6405, recorded_at: '12:00' }}
          route={{ coordinates: [[12.9716, 77.6412], [12.978, 77.64]] }}
        />
      </MemoryRouter>,
    );
    expect(container.querySelectorAll('.leaflet-container').length).toBe(2);
  });

  it('renders RouteDisplay metrics and error retry state', () => {
    const onRetry = vi.fn();
    const { rerender } = render(
      <RouteDisplay route={{ distance_km: 3.4, duration_minutes: 11.2, mode: 'drive' }} />,
    );
    expect(screen.getByText(/3.4 km/i)).toBeInTheDocument();
    expect(screen.getByText(/11 min/i)).toBeInTheDocument();

    rerender(<RouteDisplay error="Quota exceeded" onRetry={onRetry} />);
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('debounces LocationSearch against backend autocomplete endpoint', async () => {
    apiClient.get.mockResolvedValueOnce({
      data: {
        data: {
          items: [
            {
              place_id: 'p1',
              address_line1: 'Indiranagar',
              formatted: 'Indiranagar, Bengaluru, India',
              lat: 12.9716,
              lon: 77.6412,
            },
          ],
        },
      },
    });
    const onSelect = vi.fn();
    render(<LocationSearch onSelect={onSelect} />);

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Indira' } });
    await waitFor(() => {
      expect(screen.getByText('Indiranagar, Bengaluru, India')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Indiranagar, Bengaluru, India'));
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ lat: 12.9716, lon: 77.6412 }));
  });
});
