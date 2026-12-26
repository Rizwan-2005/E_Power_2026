import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import StorefrontHomePage from './StorefrontHomePage.jsx';
import { apiClient } from '../../shared/api/client.js';

const mockAddItem = vi.fn();

vi.mock('../../shared/api/client.js', () => ({
  apiClient: {
    get: vi.fn(),
  },
}));

vi.mock('../../app/AuthContext.jsx', () => ({
  useAuth: () => ({
    user: { full_name: 'Alice', role: 'CUSTOMER' },
    isAuthenticated: true,
    logout: vi.fn(),
  }),
}));

vi.mock('../../app/CartContext.jsx', () => ({
  useCart: () => ({
    cart: { items: [], item_count: 0, subtotal: '0.00', tax_amount: '0.00' },
    drawerOpen: false,
    setDrawerOpen: vi.fn(),
    location: { label: 'All areas', lat: null, lng: null, radius_km: 10 },
    setLocation: vi.fn(),
    addItem: mockAddItem,
    updateQuantity: vi.fn(),
    removeItem: vi.fn(),
    clearAll: vi.fn(),
  }),
}));

describe('StorefrontHomePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads real categories, stores, and products and calls addItem', async () => {
    apiClient.get.mockImplementation((url) => {
      if (url.includes('/categories/')) {
        return Promise.resolve({ data: { data: { items: [{ id: 'c1', name: 'Groceries', slug: 'groceries' }] } } });
      }
      if (url.includes('/stores/nearby/')) {
        return Promise.resolve({
          data: {
            data: {
              items: [
                {
                  id: 's1',
                  name: 'Green Mart',
                  slug: 'green-mart',
                  category_name: 'Groceries',
                  city: 'Bengaluru',
                  min_order_amount: '100.00',
                  is_open: true,
                  avg_rating: '4.5',
                  review_count: 10,
                },
              ],
            },
          },
        });
      }
      return Promise.resolve({
        data: {
          data: {
            items: [
              {
                id: 'p1',
                name: 'Fresh Apples',
                store_name: 'Green Mart',
                unit: '1kg',
                price: '140.00',
                compare_at_price: '180.00',
                is_orderable: true,
                inventory: { available_quantity: 12, stock_status: 'IN_STOCK' },
              },
            ],
          },
        },
      });
    });

    render(
      <MemoryRouter>
        <StorefrontHomePage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getAllByText('Green Mart').length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText('Fresh Apples')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /add/i }));
    expect(mockAddItem).toHaveBeenCalledWith('p1', 1);
  });
});
