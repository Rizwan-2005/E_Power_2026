import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import LoginPage from './LoginPage.jsx';
import { AuthContext } from './testAuthHelper.jsx';

vi.mock('../../app/AuthContext.jsx', async () => {
  const actual = await vi.importActual('../../app/AuthContext.jsx');
  const helper = await import('./testAuthHelper.jsx');
  return {
    ...actual,
    useAuth: () => helper.useMockAuth(),
  };
});

describe('LoginPage', () => {
  const mockLogin = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows Zod validation errors for empty/invalid inputs', async () => {
    render(
      <AuthContext.Provider value={{ login: mockLogin }}>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));
    await waitFor(() => {
      expect(screen.getByText(/valid email/i)).toBeInTheDocument();
      expect(screen.getByText(/password is required/i)).toBeInTheDocument();
    });
    expect(mockLogin).not.toHaveBeenCalled();
  });

  it('displays server error message when login fails', async () => {
    mockLogin.mockRejectedValueOnce({ message: 'Invalid email or password.' });
    render(
      <AuthContext.Provider value={{ login: mockLogin }}>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'bad@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: 'wrongpass' },
    });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByText('Invalid email or password.')).toBeInTheDocument();
    });
  });

  it('redirects approved vendor to /vendor after login', async () => {
    mockLogin.mockResolvedValueOnce({
      full_name: 'Ravi Store',
      role: 'VENDOR',
      vendor_profile: { approval_status: 'APPROVED' },
    });
    render(
      <AuthContext.Provider value={{ login: mockLogin }}>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/vendor" element={<div>Vendor Home</div>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'ravi@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: 'Str0ng!Pass#2026' },
    });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByText('Vendor Home')).toBeInTheDocument();
    });
  });
});
