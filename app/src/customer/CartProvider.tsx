import { randomUUID } from 'expo-crypto';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { useAuth } from '@/auth/AuthProvider';
import { CART_STORAGE_KEY, DROPOFF_MEMORY_KEY } from '@/lib/device-data';
import { encryptedStorage } from '@/lib/encrypted-storage';
import { MAX_UNITS_PER_ORDER, MAX_UNITS_PER_PRODUCT } from '@/lib/pricing';
import type { Dropoff } from './types';

type StoredCart = {
  userId: string;
  /** Product id to quantity, in the order the products were added. */
  items: Record<string, number>;
  dropoff: Dropoff | null;
  note: string;
};

type DropoffMemory = { userId: string; dropoff: Dropoff; note: string };

type CartValue = {
  ready: boolean;
  items: Record<string, number>;
  /** Total units in the cart. */
  unitCount: number;
  dropoff: Dropoff | null;
  note: string;
  quantityOf: (productId: string) => number;
  /** True when one more unit of this product can be added (10 per product, 20 per order). */
  canAdd: (productId: string) => boolean;
  /** The most units this product can have, given the rest of the cart. */
  maxFor: (productId: string) => number;
  add: (productId: string) => void;
  decrement: (productId: string) => void;
  setQuantity: (productId: string, quantity: number) => void;
  remove: (productId: string) => void;
  setDropoff: (dropoff: Dropoff) => void;
  setNote: (note: string) => void;
  /**
   * The order id for the next "Continue to payment". It stays the same while the cart, the
   * drop-off point and the note are unchanged, so a retry never creates a second order.
   */
  orderIdForAttempt: () => string;
  /** After an order is created: empties the cart and remembers the drop-off point and note. */
  completeOrder: () => void;
};

const CartContext = createContext<CartValue | null>(null);

const EMPTY: Omit<StoredCart, 'userId'> = { items: {}, dropoff: null, note: '' };

async function readJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await encryptedStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/**
 * The cart, stored encrypted on the device for the signed-in customer and kept across restarts
 * (UX.md C1). It is cleared when an order is created and when the customer signs out.
 */
export function CartProvider({ children }: { children: React.ReactNode }) {
  const { state } = useAuth();
  const userId = state.status === 'signedIn' ? state.userId : null;

  const [ready, setReady] = useState(false);
  const [cart, setCart] = useState<Omit<StoredCart, 'userId'>>(EMPTY);
  const attempt = useRef<{ orderId: string; fingerprint: string } | null>(null);

  // Load the stored cart, or start from the remembered drop-off point and note.
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void (async () => {
      const [stored, memory] = await Promise.all([
        readJson<StoredCart>(CART_STORAGE_KEY),
        readJson<DropoffMemory>(DROPOFF_MEMORY_KEY),
      ]);
      if (cancelled) return;
      const remembered = memory?.userId === userId ? memory : null;
      if (stored?.userId === userId) {
        setCart({
          items: stored.items ?? {},
          dropoff: stored.dropoff ?? remembered?.dropoff ?? null,
          note: stored.dropoff ? (stored.note ?? '') : (remembered?.note ?? stored.note ?? ''),
        });
      } else {
        setCart({ items: {}, dropoff: remembered?.dropoff ?? null, note: remembered?.note ?? '' });
      }
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Save every change.
  useEffect(() => {
    if (!ready || !userId) return;
    void encryptedStorage.setItem(CART_STORAGE_KEY, JSON.stringify({ userId, ...cart })).catch(() => undefined);
  }, [cart, ready, userId]);

  const unitCount = useMemo(() => Object.values(cart.items).reduce((n, q) => n + q, 0), [cart.items]);

  const maxFor = useCallback(
    (productId: string) => {
      const current = cart.items[productId] ?? 0;
      return Math.min(MAX_UNITS_PER_PRODUCT, MAX_UNITS_PER_ORDER - (unitCount - current));
    },
    [cart.items, unitCount],
  );

  const setQuantity = useCallback((productId: string, quantity: number) => {
    setCart((current) => {
      const others = Object.entries(current.items).reduce((n, [id, q]) => (id === productId ? n : n + q), 0);
      const clamped = Math.max(0, Math.min(quantity, MAX_UNITS_PER_PRODUCT, MAX_UNITS_PER_ORDER - others));
      const items = { ...current.items };
      if (clamped === 0) delete items[productId];
      else items[productId] = clamped;
      return { ...current, items };
    });
  }, []);

  const completeOrder = useCallback(() => {
    attempt.current = null;
    setCart((current) => {
      if (userId && current.dropoff) {
        const memory: DropoffMemory = { userId, dropoff: current.dropoff, note: current.note };
        void encryptedStorage.setItem(DROPOFF_MEMORY_KEY, JSON.stringify(memory)).catch(() => undefined);
      }
      return { ...current, items: {} };
    });
  }, [userId]);

  const value = useMemo<CartValue>(() => {
    const quantityOf = (productId: string) => cart.items[productId] ?? 0;
    return {
      ready,
      items: cart.items,
      unitCount,
      dropoff: cart.dropoff,
      note: cart.note,
      quantityOf,
      maxFor,
      canAdd: (productId) => quantityOf(productId) < maxFor(productId),
      add: (productId) => setQuantity(productId, quantityOf(productId) + 1),
      decrement: (productId) => setQuantity(productId, quantityOf(productId) - 1),
      setQuantity,
      remove: (productId) => setQuantity(productId, 0),
      setDropoff: (dropoff) => setCart((current) => ({ ...current, dropoff })),
      setNote: (note) => setCart((current) => (current.note === note ? current : { ...current, note })),
      orderIdForAttempt: () => {
        const fingerprint = JSON.stringify([cart.items, cart.dropoff?.latitude, cart.dropoff?.longitude, cart.note.trim()]);
        if (attempt.current?.fingerprint !== fingerprint) attempt.current = { orderId: randomUUID(), fingerprint };
        return attempt.current.orderId;
      },
      completeOrder,
    };
  }, [ready, cart, unitCount, maxFor, setQuantity, completeOrder]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartValue {
  const value = useContext(CartContext);
  if (!value) throw new Error('useCart must be used inside CartProvider');
  return value;
}
