import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute from './ProtectedRoute.jsx';
import { LoadingSpinner } from '../shared/components/feedback/index.js';

const SystemStatusPage = lazy(() => import('../pages/SystemStatusPage.jsx'));
const LoginPage = lazy(() => import('../pages/auth/LoginPage.jsx'));
const RegisterPage = lazy(() => import('../pages/auth/RegisterPage.jsx'));
const ForgotPasswordPage = lazy(() => import('../pages/auth/ForgotPasswordPage.jsx'));
const ResetPasswordPage = lazy(() => import('../pages/auth/ResetPasswordPage.jsx'));
const StorefrontHomePage = lazy(() => import('../portals/customer/StorefrontHomePage.jsx'));
const StoreDetailPage = lazy(() => import('../portals/customer/StoreDetailPage.jsx'));
const SearchResultsPage = lazy(() => import('../portals/customer/SearchResultsPage.jsx'));
const ProductDetailPage = lazy(() => import('../portals/customer/ProductDetailPage.jsx'));
const CartPage = lazy(() => import('../portals/customer/CartPage.jsx'));
const CheckoutPage = lazy(() => import('../portals/customer/CheckoutPage.jsx'));
const CustomerOrdersPage = lazy(() => import('../portals/customer/CustomerOrdersPage.jsx'));
const CustomerOrderDetailPage = lazy(() => import('../portals/customer/CustomerOrderDetailPage.jsx'));
const CustomerAccountPage = lazy(() => import('../portals/customer/CustomerAccountPage.jsx'));
const VendorDashboardPage = lazy(() => import('../portals/vendor/VendorDashboardPage.jsx'));
const DeliveryDashboardPage = lazy(() => import('../portals/delivery/DeliveryDashboardPage.jsx'));
const AdminDashboardPage = lazy(() => import('../portals/admin/AdminDashboardPage.jsx'));
const PendingGatePage = lazy(() => import('../portals/shared/PendingGatePage.jsx'));

function RouteFallback() {
  return (
    <div className="min-h-screen bg-surface-canvas flex items-center justify-center">
      <LoadingSpinner label="Loading page..." />
    </div>
  );
}

export default function AppRouter() {
  return (
    <BrowserRouter>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          {/* Public storefront & system routes */}
          <Route path="/" element={<StorefrontHomePage />} />
          <Route path="/stores/:slug" element={<StoreDetailPage />} />
          <Route path="/search" element={<SearchResultsPage />} />
          <Route path="/products/:id" element={<ProductDetailPage />} />
          <Route path="/status" element={<SystemStatusPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          {/* Protected Customer routes */}
          <Route path="/customer/*" element={<ProtectedRoute allowedRoles={['CUSTOMER']}><StorefrontHomePage /></ProtectedRoute>} />
          <Route path="/cart" element={<ProtectedRoute allowedRoles={['CUSTOMER']}><CartPage /></ProtectedRoute>} />
          <Route path="/checkout" element={<ProtectedRoute allowedRoles={['CUSTOMER']}><CheckoutPage /></ProtectedRoute>} />
          <Route path="/orders" element={<ProtectedRoute allowedRoles={['CUSTOMER']}><CustomerOrdersPage /></ProtectedRoute>} />
          <Route path="/orders/:id" element={<ProtectedRoute allowedRoles={['CUSTOMER']}><CustomerOrderDetailPage /></ProtectedRoute>} />
          <Route path="/account/*" element={<ProtectedRoute allowedRoles={['CUSTOMER']}><CustomerAccountPage /></ProtectedRoute>} />

          {/* Vendor */}
          <Route path="/vendor/pending" element={<ProtectedRoute allowedRoles={['VENDOR']}><PendingGatePage roleType="VENDOR" /></ProtectedRoute>} />
          <Route path="/vendor/*" element={<ProtectedRoute allowedRoles={['VENDOR']} requireApproved><VendorDashboardPage /></ProtectedRoute>} />

          {/* Delivery Partner */}
          <Route path="/delivery/pending" element={<ProtectedRoute allowedRoles={['DELIVERY_PARTNER']}><PendingGatePage roleType="DELIVERY_PARTNER" /></ProtectedRoute>} />
          <Route path="/delivery/*" element={<ProtectedRoute allowedRoles={['DELIVERY_PARTNER']} requireApproved><DeliveryDashboardPage /></ProtectedRoute>} />

          {/* Platform Admin */}
          <Route path="/admin/*" element={<ProtectedRoute allowedRoles={['ADMIN']}><AdminDashboardPage /></ProtectedRoute>} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
