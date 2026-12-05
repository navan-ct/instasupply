import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { useCatchUp } from '@/hooks/useCatchUp';
import { classifyCommonFailure } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import type { Product, Store } from './types';

type LoadState = 'loading' | 'ready' | 'error';

type CatalogValue = {
  state: LoadState;
  store: Store | null;
  /** Available products first, then the unavailable ones. */
  products: Product[];
  productById: Map<string, Product>;
  refreshing: boolean;
  /** Reloads the store and the products. Resolves to false when the request failed. */
  refresh: (options?: { silent?: boolean }) => Promise<boolean>;
};

const CatalogContext = createContext<CatalogValue | null>(null);

const STORE_COLUMNS = 'name, address, latitude, longitude, base_fee_cents, fee_per_km_cents, max_distance_km';
const PRODUCT_COLUMNS = 'id, name, description, price_cents, image_path, is_available';

/** The store and the product list, shared by the shop, the cart and the drop-off screens. */
export function CatalogProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<LoadState>('loading');
  const [store, setStore] = useState<Store | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const loaded = useRef(false);

  const refresh = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setRefreshing(loaded.current);
    const [storeResult, productResult] = await Promise.all([
      supabase.from('store').select(STORE_COLUMNS).eq('id', 1).maybeSingle(),
      supabase
        .from('products')
        .select(PRODUCT_COLUMNS)
        .order('is_available', { ascending: false })
        .order('sort_order')
        .order('name'),
    ]);
    setRefreshing(false);
    const error = storeResult.error ?? productResult.error;
    if (error) {
      await classifyCommonFailure(error);
      // Content already on screen stays visible (UX.md Section 4.1).
      if (!loaded.current) setState('error');
      return false;
    }
    const s = storeResult.data as Store | null;
    setStore(s ? { ...s, max_distance_km: Number(s.max_distance_km) } : null);
    setProducts((productResult.data ?? []) as Product[]);
    loaded.current = true;
    setState('ready');
    return true;
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useCatchUp(() => void refresh({ silent: true }));

  const value = useMemo<CatalogValue>(
    () => ({
      state,
      store,
      products,
      productById: new Map(products.map((p) => [p.id, p])),
      refreshing,
      refresh: async (options) => {
        if (state === 'error') setState('loading');
        return refresh(options);
      },
    }),
    [state, store, products, refreshing, refresh],
  );

  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
}

export function useCatalog(): CatalogValue {
  const value = useContext(CatalogContext);
  if (!value) throw new Error('useCatalog must be used inside CatalogProvider');
  return value;
}

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;

/** Public URL of a product photo in the `product-images` bucket. */
export function productImageUrl(path: string | null): string | null {
  return path ? `${url}/storage/v1/object/public/product-images/${encodeURIComponent(path)}` : null;
}
