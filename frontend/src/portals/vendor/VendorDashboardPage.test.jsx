import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import VendorDashboardPage from './VendorDashboardPage.jsx';
import { apiClient } from '../../shared/api/client.js';

vi.mock('../../shared/api/client.js', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('../../app/AuthContext.jsx', () => ({
  useAuth: () => ({
    user: {
      full_name: 'Ravi Owner',
      email: 'ravi@test.local',
      role: 'VENDOR',
      vendor_profile: { business_name: 'Green Mart', approval_status: 'APPROVED' },
    },
    logout: vi.fn(),
    refreshUser: vi.fn(),
  }),
}));

describe('VendorDashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists stores and toggles open/close status via API', async () => {
    apiClient.get.mockImplementation((url) => {
      if (url.includes('categories')) {
        return Promise.resolve({ data: { data: { items: [{ id: 'c-1', name: 'Groceries' }] } } });
      }
      return Promise.resolve({
        data: {
          data: {
            items: [
              {
                id: 's-1',
                name: 'Green Mart HQ',
                category: 'c-1',
                category_name: 'Groceries',
                address_line: '100 Feet Rd',
                city: 'Bengaluru',
                state: 'KA',
                postal_code: '560038',
                latitude: '12.971600',
                longitude: '77.641200',
                delivery_radius_km: '5.00',
                min_order_amount: '100.00',
                approval_status: 'APPROVED',
                is_open: true,
                operating_hours: [],
              },
            ],
          },
        },
      });
    });
    apiClient.patch.mockResolvedValueOnce({ data: { message: 'Store is now closed.' } });

    render(
      <MemoryRouter>
        <VendorDashboardPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Green Mart HQ')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /close store/i }));
    await waitFor(() => {
      expect(apiClient.patch).toHaveBeenCalledWith('/vendor/stores/s-1/status/', { is_open: false });
    });
  });
});
