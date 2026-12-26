import ErrorBoundary from './app/ErrorBoundary.jsx';
import { AuthProvider } from './app/AuthContext.jsx';
import { CartProvider } from './app/CartContext.jsx';
import { ToastProvider } from './shared/components/feedback/ToastProvider.jsx';
import AppRouter from './app/router.jsx';

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <CartProvider>
            <AppRouter />
          </CartProvider>
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
