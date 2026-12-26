import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiClient, setAccessToken, setOnUnauthorizedHandler } from '../shared/api/client.js';
import { ENDPOINTS } from '../shared/api/endpoints.js';

const AuthContext = createContext(null);

export function getHomeRouteForUser(user) {
  if (!user) return '/login';
  switch (user.role) {
    case 'ADMIN':
      return '/admin';
    case 'VENDOR':
      return user.vendor_profile?.approval_status === 'APPROVED' ? '/vendor' : '/vendor/pending';
    case 'DELIVERY_PARTNER':
      return user.delivery_profile?.verification_status === 'VERIFIED'
        ? '/delivery'
        : '/delivery/pending';
    default:
      return '/customer';
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(true);

  const clearSession = useCallback(() => {
    setAccessToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    setOnUnauthorizedHandler(() => {
      clearSession();
    });
    return () => setOnUnauthorizedHandler(null);
  }, [clearSession]);

  const bootstrapSession = useCallback(async () => {
    try {
      const refreshRes = await apiClient.post(ENDPOINTS.auth.refresh);
      const access = refreshRes.data?.data?.access;
      if (access) {
        setAccessToken(access);
        const meRes = await apiClient.get(ENDPOINTS.auth.me);
        setUser(meRes.data?.data?.user ?? null);
      } else {
        clearSession();
      }
    } catch {
      clearSession();
    } finally {
      setInitializing(false);
    }
  }, [clearSession]);

  useEffect(() => {
    bootstrapSession();
  }, [bootstrapSession]);

  const login = useCallback(async (credentials) => {
    const res = await apiClient.post(ENDPOINTS.auth.login, credentials);
    const { access, user: loggedInUser } = res.data.data;
    setAccessToken(access);
    setUser(loggedInUser);
    return loggedInUser;
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiClient.post(ENDPOINTS.auth.logout);
    } catch {
      // Clear local session even if server cookie was already expired.
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const refreshUser = useCallback(async () => {
    const res = await apiClient.get(ENDPOINTS.auth.me);
    const nextUser = res.data?.data?.user ?? null;
    setUser(nextUser);
    return nextUser;
  }, []);

  const value = {
    user,
    initializing,
    isAuthenticated: Boolean(user),
    login,
    logout,
    refreshUser,
    clearSession,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
