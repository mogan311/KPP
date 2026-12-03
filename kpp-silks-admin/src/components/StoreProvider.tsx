'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { AdminMember, Product } from '@/lib/types';

export interface CartEntry {
  product: Pick<
    Product,
    'id' | 'sku' | 'name' | 'price_inr' | 'mrp_inr' | 'discount_percent' | 'image_url' | 'stock_count' | 'is_out_of_stock'
  >;
  quantity: number;
}

interface AuthSessionState {
  loading: boolean;
  authenticated: boolean;
  user: { id: string; email?: string } | null;
  adminMember: (AdminMember & { permissions: string[] }) | null;
}

interface StoreContextValue {
  cart: CartEntry[];
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  addToCart: (product: CartEntry['product'], qty?: number) => void;
  updateQty: (productId: string, qty: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  cartCount: number;
  cartSubtotal: number;
  auth: AuthSessionState;
  refreshAuth: () => Promise<void>;
  signOut: () => Promise<void>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const CART_STORAGE_KEY = 'kpp-silks-bag-v2';

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [auth, setAuth] = useState<AuthSessionState>({
    loading: true,
    authenticated: false,
    user: null,
    adminMember: null
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setCart(parsed);
      }
    } catch {
      // ignore localStorage parse failures
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store' });
      if (!res.ok) {
        setAuth({ loading: false, authenticated: false, user: null, adminMember: null });
        return;
      }
      const data = await res.json();
      setAuth({
        loading: false,
        authenticated: Boolean(data.authenticated),
        user: data.user ?? null,
        adminMember: data.adminMember ?? null
      });
    } catch {
      setAuth({ loading: false, authenticated: false, user: null, adminMember: null });
    }
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  // Privacy-conscious session heartbeat (hashed token, 30-day retention)
  useEffect(() => {
    let token = '';
    try {
      token = sessionStorage.getItem('kpp-session-id') || '';
      if (!token) {
        token = crypto.randomUUID();
        sessionStorage.setItem('kpp-session-id', token);
      }
    } catch {
      token = `anon-${Date.now()}`;
    }

    const ping = () => {
      fetch('/api/telemetry/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionToken: token })
      }).catch(() => {});
    };

    ping();
    const timer = setInterval(ping, 60_000);
    return () => clearInterval(timer);
  }, []);

  const addToCart = useCallback((product: CartEntry['product'], qty = 1) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === product.id);
      const maxStock = Math.max(1, Number(product.stock_count || 1));
      if (existing) {
        return prev.map((c) =>
          c.product.id === product.id
            ? { ...c, quantity: Math.min(maxStock, c.quantity + qty) }
            : c
        );
      }
      return [...prev, { product, quantity: Math.min(maxStock, Math.max(1, qty)) }];
    });
    setCartOpen(true);
  }, []);

  const updateQty = useCallback((productId: string, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((c) => c.product.id !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((c) =>
        c.product.id === productId
          ? { ...c, quantity: Math.min(Math.max(1, c.product.stock_count || 1), qty) }
          : c
      )
    );
  }, []);

  const removeFromCart = useCallback((productId: string) => {
    setCart((prev) => prev.filter((c) => c.product.id !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const signOut = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    await refreshAuth();
  }, [refreshAuth]);

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const cartSubtotal = cart.reduce(
    (sum, item) => sum + Number(item.product.price_inr || 0) * item.quantity,
    0
  );

  return (
    <StoreContext.Provider
      value={{
        cart,
        cartOpen,
        setCartOpen,
        addToCart,
        updateQty,
        removeFromCart,
        clearCart,
        cartCount,
        cartSubtotal,
        auth,
        refreshAuth,
        signOut
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
