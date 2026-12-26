import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import SystemStatusPage from './SystemStatusPage.jsx';
import { healthClient } from '../shared/api/client.js';

vi.mock('../shared/api/client.js', () => ({
  healthClient: {
    get: vi.fn(),
  },
}));

describe('SystemStatusPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders live infrastructure health when backend responds', async () => {
    healthClient.get.mockResolvedValueOnce({
      data: {
        success: true,
        message: 'Service is healthy',
        data: {
          service: 'hyperlocal-api',
          version: '1.0.0',
          status: 'healthy',
          timestamp: '2026-12-25T12:00:00Z',
          checks: {
            database: { status: 'ok', engine: 'mysql' },
            redis: { status: 'ok' },
          },
        },
      },
    });

    render(<SystemStatusPage />);

    await waitFor(() => {
      expect(screen.getByText('healthy')).toBeInTheDocument();
    });
    expect(screen.getByText('mysql')).toBeInTheDocument();
    expect(screen.getByText('Customer Storefront')).toBeInTheDocument();
    expect(screen.getByText('Vendor Dashboard')).toBeInTheDocument();
  });

  it('renders ErrorState when backend is unreachable', async () => {
    healthClient.get.mockRejectedValueOnce(new Error('Network Error'));

    render(<SystemStatusPage />);

    await waitFor(() => {
      expect(screen.getByText('Backend API Unreachable')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument();
  });
});
