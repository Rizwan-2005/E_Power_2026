import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { VendorInventoryPanel, VendorProductsPanel } from './VendorCatalogPanels.jsx';
import { apiClient } from '../../shared/api/client.js';

vi.mock('../../shared/api/client.js', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('VendorCatalogPanels', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders products with stock status badges', async () => {
    apiClient.get.mockImplementation((url) => {
      if (url.includes('categories')) {
        return Promise.resolve({ data: { data: { items: [{ id: 'c-1', name: 'Dairy' }] } } });
      }
      return Promise.resolve({
        data: {
          data: {
            items: [
              {
                id: 'p-1',
                store: 's-1',
                store_name: 'Green Mart',
                name: 'Organic Milk',
                sku: 'MLK-1L',
                unit: '1L',
                price: '65.00',
                tax_rate: '0.00',
                is_active: true,
                images: [],
                inventory: {
                  stock_quantity: 3,
                  reserved_quantity: 0,
                  available_quantity: 3,
                  low_stock_threshold: 5,
                  is_available: true,
                  stock_status: 'LOW_STOCK',
                },
              },
            ],
          },
        },
      });
    });

    render(<VendorProductsPanel stores={[{ id: 's-1', name: 'Green Mart' }]} />);

    await waitFor(() => {
      expect(screen.getByText('Organic Milk')).toBeInTheDocument();
    });
    expect(screen.getByText(/3 · LOW STOCK/i)).toBeInTheDocument();
  });

  it('submits inventory stock adjustment via modal', async () => {
    apiClient.get.mockResolvedValue({
      data: {
        data: {
          items: [
            {
              product_id: 'p-1',
              product_name: 'Organic Milk',
              sku: 'MLK-1L',
              store_name: 'Green Mart',
              inventory: {
                stock_quantity: 5,
                reserved_quantity: 1,
                available_quantity: 4,
                is_available: true,
                stock_status: 'LOW_STOCK',
              },
            },
          ],
        },
      },
    });
    apiClient.patch.mockResolvedValueOnce({ data: { message: 'Inventory updated.' } });

    render(<VendorInventoryPanel />);

    await waitFor(() => {
      expect(screen.getByText('Organic Milk')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /adjust stock/i }));
    fireEvent.change(screen.getByLabelText(/quantity change/i), { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: /save adjustment/i }));

    await waitFor(() => {
      expect(apiClient.patch).toHaveBeenCalledWith(
        '/vendor/inventory/p-1/adjust/',
        expect.objectContaining({ delta: 10, reason: 'RESTOCK', is_available: true }),
      );
    });
  });
});
