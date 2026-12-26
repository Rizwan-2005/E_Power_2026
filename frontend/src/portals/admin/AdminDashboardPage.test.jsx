import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AdminDashboardPage from './AdminDashboardPage.jsx';
import { apiClient } from '../../shared/api/client.js';

vi.mock('../../shared/api/client.js', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
  },
}));

vi.mock('../../app/AuthContext.jsx', () => ({
  useAuth: () => ({
    user: { full_name: 'Admin User', email: 'admin@test.local', role: 'ADMIN' },
    logout: vi.fn(),
  }),
}));

describe('AdminDashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads pending vendors and calls approve API', async () => {
    apiClient.get.mockImplementation((url) => {
      if (url.includes('portal/admin')) {
        return Promise.resolve({
          data: {
            data: {
              metrics: {
                total_users: 4,
                pending_vendors: 1,
                pending_delivery_partners: 0,
                approved_vendors: 0,
              },
            },
          },
        });
      }
      return Promise.resolve({
        data: {
          data: {
            items: [
              {
                id: 'v-1',
                business_name: 'Fresh Basket',
                business_license_no: 'LIC-101',
                user_full_name: 'Meera',
                user_email: 'meera@test.local',
                approval_status: 'PENDING',
              },
            ],
          },
        },
      });
    });
    apiClient.post.mockResolvedValueOnce({ data: { message: 'Vendor approved.' } });

    render(
      <MemoryRouter>
        <AdminDashboardPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Fresh Basket')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /approve/i }));
    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith('/admin/vendors/v-1/approve/', {});
    });
  });
});
