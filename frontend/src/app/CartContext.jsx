import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiClient } from '../shared/api/client.js';
import { ENDPOINTS } from '../shared/api/endpoints.js';
import { useAuth } from './AuthContext.jsx';
import { ConfirmDialog } from '../shared/components/ui/index.js';
import { useToast } from '../shared/components/feedback/index.js';

const CartContext = createContext(null);

const LOCATION_STORAGE_KEY = 'hyperlocal_selected_location';

function loadSavedLocation() {
  try {
    const raw = localStorage.getItem(LOCATION_STORAGE_KEY);
    return raw ? JSON.parse(raw) : { label: 'All areas', lat: null, lng: null, radius_km: 10 };
  } catch {
    return { label: 'All areas', lat: null, lng: null, radius_km: 10 };
  }
}

export function CartProvider({ children }) {
  const { user, isAuthenticated } = useAuth();
  const { showToast } = useToast();
  const isCustomer = isAuthenticated && user?.role === 'CUSTOMER';

  const [cart, setCart] = useState({ items: [], item_count: 0, subtotal: '0.00', tax_amount: '0.00', store: null });
  const [loading, setLoading] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [conflict, setConflict] = useState(null);
  const [location, setLocationState] = useState(loadSavedLocation);

  const setLocation = useCallback((nextLoc) => {
    setLocationState(nextLoc);
    try {
      localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(nextLoc));
    } catch {
      // Ignore storage quota issues
    }
  }, []);

  const refreshCart = useCallback(async () => {
    if (!isCustomer) {
      setCart({ items: [], item_count: 0, subtotal: '0.00', tax_amount: '0.00', store: null });
      return;
    }
    setLoading(true);
    try {
      const res = await apiClient.get(ENDPOINTS.cart.detail);
      setCart(res.data?.data?.cart ?? { items: [], item_count: 0, subtotal: '0.00', tax_amount: '0.00', store: null });
    } catch {
      // Keep last known cart silently on background fetch
    } finally {
      setLoading(false);
    }
  }, [isCustomer]);

  useEffect(() => {
    refreshCart();
  }, [refreshCart]);

  const addItem = useCallback(
    async (productId, quantity = 1, replaceCart = false) => {
      if (!isCustomer) {
        showToast({ message: 'Please sign in as a customer to add items to your cart.', tone: 'info' });
        return { ok: false, requireAuth: true };
      }
      try {
        const res = await apiClient.post(ENDPOINTS.cart.items, {
          product_id: productId,
          quantity,
          replace_cart: replaceCart,
        });
        setCart(res.data.data.cart);
        showToast({ message: 'Added to cart.', tone: 'success' });
        return { ok: true };
      } catch (err) {
        if (err.status === 409 && err.errors?.code === 'STORE_CONFLICT') {
          setConflict({
            productId,
            quantity,
            currentStore: err.errors.current_store,
            requestedStore: err.errors.requested_store,
          });
          return { ok: false, conflict: true };
        }
        showToast({ message: err.message || 'Could not add item to cart.', tone: 'error' });
        return { ok: false };
      }
    },
    [isCustomer, showToast],
  );

  const updateQuantity = useCallback(
    async (itemId, quantity) => {
      try {
        if (quantity <= 0) {
          const res = await apiClient.delete(ENDPOINTS.cart.itemDetail(itemId));
          setCart(res.data.data.cart);
          return;
        }
        const res = await apiClient.patch(ENDPOINTS.cart.itemDetail(itemId), { quantity });
        setCart(res.data.data.cart);
      } catch (err) {
        showToast({ message: err.message || 'Could not update quantity.', tone: 'error' });
      }
    },
    [showToast],
  );

  const removeItem = useCallback(
    async (itemId) => {
      try {
        const res = await apiClient.delete(ENDPOINTS.cart.itemDetail(itemId));
        setCart(res.data.data.cart);
        showToast({ message: 'Item removed from cart.', tone: 'success' });
      } catch (err) {
        showToast({ message: err.message || 'Could not remove item.', tone: 'error' });
      }
    },
    [showToast],
  );

  const clearAll = useCallback(async () => {
    try {
      const res = await apiClient.delete(ENDPOINTS.cart.detail);
      setCart(res.data.data.cart);
      showToast({ message: 'Cart cleared.', tone: 'success' });
    } catch (err) {
      showToast({ message: err.message || 'Could not clear cart.', tone: 'error' });
    }
  }, [showToast]);

  const confirmReplaceCart = async () => {
    if (!conflict) return;
    const { productId, quantity } = conflict;
    setConflict(null);
    await addItem(productId, quantity, true);
  };

  return (
    <CartContext.Provider
      value={{
        cart,
        loading,
        drawerOpen,
        setDrawerOpen,
        location,
        setLocation,
        refreshCart,
        addItem,
        updateQuantity,
        removeItem,
        clearAll,
      }}
    >
      {children}
      <ConfirmDialog
        open={Boolean(conflict)}
        onClose={() => setConflict(null)}
        onConfirm={confirmReplaceCart}
        title="Replace items in your cart?"
        description={`Your cart currently has items from ${conflict?.currentStore}. Clear it and start a new cart from ${conflict?.requestedStore}?`}
        confirmLabel="Replace Cart"
        variant="primary"
      />
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used inside CartProvider');
  }
  return ctx;
}
