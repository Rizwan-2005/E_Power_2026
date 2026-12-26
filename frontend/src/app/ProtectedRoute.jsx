import { Navigate, useLocation } from 'react-router-dom';
import { useAuth, getHomeRouteForUser } from './AuthContext.jsx';
import { LoadingSpinner } from '../shared/components/feedback/index.js';

export default function ProtectedRoute({
  children,
  allowedRoles = [],
  requireApproved = false,
}) {
  const { user, initializing, isAuthenticated } = useAuth();
  const location = useLocation();

  if (initializing) {
    return (
      <div className="min-h-screen bg-surface-canvas flex items-center justify-center">
        <LoadingSpinner label="Verifying your session..." />
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return <Navigate to={getHomeRouteForUser(user)} replace />;
  }

  if (requireApproved) {
    if (
      user.role === 'VENDOR' &&
      user.vendor_profile?.approval_status !== 'APPROVED'
    ) {
      return <Navigate to="/vendor/pending" replace />;
    }
    if (
      user.role === 'DELIVERY_PARTNER' &&
      user.delivery_profile?.verification_status !== 'VERIFIED'
    ) {
      return <Navigate to="/delivery/pending" replace />;
    }
  }

  return children;
}
