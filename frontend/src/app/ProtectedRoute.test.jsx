import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './ProtectedRoute.jsx';

const mockState = { user: null, isAuthenticated: false, initializing: false };

vi.mock('./AuthContext.jsx', async () => {
  const actual = await vi.importActual('./AuthContext.jsx');
  return {
    ...actual,
    useAuth: () => mockState,
  };
});

describe('ProtectedRoute', () => {
  it('redirects guest to /login', () => {
    mockState.user = null;
    mockState.isAuthenticated = false;
    mockState.initializing = false;

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route path="/login" element={<div>Login Screen</div>} />
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <div>Admin Secret</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Login Screen')).toBeInTheDocument();
    expect(screen.queryByText('Admin Secret')).not.toBeInTheDocument();
  });

  it('blocks customer from accessing /admin and sends to /customer', () => {
    mockState.user = { role: 'CUSTOMER', full_name: 'Alice' };
    mockState.isAuthenticated = true;

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route path="/customer" element={<div>Customer Portal</div>} />
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <div>Admin Secret</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Customer Portal')).toBeInTheDocument();
  });

  it('routes pending vendor to /vendor/pending gate', () => {
    mockState.user = {
      role: 'VENDOR',
      vendor_profile: { approval_status: 'PENDING' },
    };
    mockState.isAuthenticated = true;

    render(
      <MemoryRouter initialEntries={['/vendor']}>
        <Routes>
          <Route path="/vendor/pending" element={<div>Pending Gate</div>} />
          <Route
            path="/vendor"
            element={
              <ProtectedRoute allowedRoles={['VENDOR']} requireApproved>
                <div>Approved Vendor Portal</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Pending Gate')).toBeInTheDocument();
  });
});
