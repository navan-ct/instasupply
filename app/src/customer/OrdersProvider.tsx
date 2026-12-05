import type { RealtimeChannel } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { useAuth } from '@/auth/AuthProvider';
import { useCatchUp } from '@/hooks/useCatchUp';
import { supabase } from '@/lib/supabase';
import type { Order, OrderDelivery, OrderPayment } from './types';

const PAGE_SIZE = 20;

export const ORDER_COLUMNS = [
  'id, status, created_at, payment_due_at, paid_at, cancelled_at, expired_at, item_count',
  'items_subtotal_cents, delivery_distance_km, delivery_fee_cents, total_cents',
  'dropoff_latitude, dropoff_longitude, dropoff_note',
  'payment:payments(status, refund_status, refund_amount_cents, refunded_at, last_payment_failed_at)',
].join(', ');

const DELIVERY_COLUMNS = 'status, driver_id, driver_first_name, assigned_at, picked_up_at, delivered_at';

type Row = Omit<Order, 'payment' | 'delivery'> & {
  payment: OrderPayment | OrderPayment[] | null;
  delivery: OrderDelivery | OrderDelivery[] | null;
};

const one = <T,>(value: T | T[] | null): T | null => (Array.isArray(value) ? (value[0] ?? null) : value);

function toOrder(row: Row): Order {
  return {
    ...row,
    delivery_distance_km: Number(row.delivery_distance_km),
    payment: one(row.payment),
    delivery: one(row.delivery),
  };
}

type LoadState = 'loading' | 'ready' | 'error';
export type LiveState = 'connected' | 'reconnecting';

type OrdersValue = {
  state: LoadState;
  /** Newest first. */
  orders: Order[];
  get: (orderId: string) => Order | undefined;
  refreshing: boolean;
  refresh: (options?: { silent?: boolean }) => Promise<boolean>;
  hasMore: boolean;
  loadingMore: boolean;
  loadMore: () => Promise<void>;
  /** Reloads one order. Resolves to null when it does not exist or is not the customer's. */
  fetchOrder: (orderId: string) => Promise<Order | null | 'error'>;
  /** Orders paid in PaymentSheet on this device that the server has not confirmed yet. */
  paidOnDevice: Record<string, number>;
  markPaidOnDevice: (orderId: string) => void;
  clearPaidOnDevice: (orderId: string) => void;
  live: LiveState;
  /** Called with the order id whenever Realtime reports a change to that order. */
  onOrderChange: (listener: (orderId: string) => void) => () => void;
};

const OrdersContext = createContext<OrdersValue | null>(null);

/**
 * The customer's orders, kept up to date through Realtime (UX.md Section 4.4). The shop's active
 * order notice, the order list and the order screen all read from here.
 */
export function OrdersProvider({ children }: { children: React.ReactNode }) {
  const { state: auth } = useAuth();
  const userId = auth.status === 'signedIn' ? auth.userId : null;

  const [state, setState] = useState<LoadState>('loading');
  const [byId, setById] = useState<Record<string, Order>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [pagesLoaded, setPagesLoaded] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [paidOnDevice, setPaidOnDevice] = useState<Record<string, number>>({});
  const [live, setLive] = useState<LiveState>('connected');
  const listeners = useRef(new Set<(orderId: string) => void>());
  const loaded = useRef(false);

  const merge = useCallback((orders: Order[]) => {
    if (orders.length === 0) return;
    setById((current) => {
      const next = { ...current };
      for (const order of orders) next[order.id] = order;
      return next;
    });
  }, []);

  const fetchPages = useCallback(
    async (pages: number) => {
      const [unpaid, inProgress, recent] = await Promise.all([
        supabase
          .from('orders')
          .select(`${ORDER_COLUMNS}, delivery:deliveries(${DELIVERY_COLUMNS})`)
          .eq('status', 'pending_payment'),
        supabase
          .from('orders')
          .select(`${ORDER_COLUMNS}, delivery:deliveries!inner(${DELIVERY_COLUMNS})`)
          .eq('status', 'paid')
          .in('delivery.status', ['unassigned', 'assigned', 'picked_up']),
        supabase
          .from('orders')
          .select(`${ORDER_COLUMNS}, delivery:deliveries(${DELIVERY_COLUMNS})`)
          .order('created_at', { ascending: false })
          .range(0, pages * PAGE_SIZE - 1),
      ]);
      const error = unpaid.error ?? inProgress.error ?? recent.error;
      if (error) return { ok: false as const };
      const rows = [...(unpaid.data ?? []), ...(inProgress.data ?? []), ...(recent.data ?? [])] as unknown as Row[];
      return { ok: true as const, orders: rows.map(toOrder), more: (recent.data?.length ?? 0) === pages * PAGE_SIZE };
    },
    [],
  );

  const refresh = useCallback(
    async ({ silent = false } = {}) => {
      if (!userId) return false;
      if (!silent && loaded.current) setRefreshing(true);
      const result = await fetchPages(pagesLoaded);
      setRefreshing(false);
      if (!result.ok) {
        if (!loaded.current) setState('error');
        return false;
      }
      merge(result.orders);
      setHasMore(result.more);
      loaded.current = true;
      setState('ready');
      return true;
    },
    [userId, fetchPages, pagesLoaded, merge],
  );

  const refreshRef = useRef(refresh);
  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);

  useEffect(() => {
    if (userId) void refreshRef.current();
  }, [userId]);

  useCatchUp(() => void refreshRef.current({ silent: true }), !!userId);

  const fetchOrder = useCallback(
    async (orderId: string): Promise<Order | null | 'error'> => {
      const { data, error } = await supabase
        .from('orders')
        .select(`${ORDER_COLUMNS}, delivery:deliveries(${DELIVERY_COLUMNS})`)
        .eq('id', orderId)
        .maybeSingle();
      if (error) return 'error';
      if (!data) return null;
      const order = toOrder(data as unknown as Row);
      merge([order]);
      return order;
    },
    [merge],
  );

  // Live updates: any change to the customer's orders, payments or deliveries reloads that order.
  useEffect(() => {
    if (!userId) return;
    let channel: RealtimeChannel | null = null;
    let lostConnection = false;
    const changed = (orderId: string | undefined) => {
      if (!orderId) return;
      void fetchOrder(orderId).then(() => listeners.current.forEach((listener) => listener(orderId)));
    };
    const filter = `customer_id=eq.${userId}`;
    channel = supabase
      .channel(`customer-orders:${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter }, (payload) =>
        changed((payload.new as { id?: string }).id),
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payments', filter }, (payload) =>
        changed((payload.new as { order_id?: string }).order_id),
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'deliveries', filter }, (payload) =>
        changed((payload.new as { order_id?: string }).order_id),
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setLive('connected');
          if (lostConnection) {
            lostConnection = false;
            void refreshRef.current({ silent: true });
          }
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          lostConnection = true;
          setLive('reconnecting');
        }
      });
    return () => {
      if (channel) void supabase.removeChannel(channel);
    };
  }, [userId, fetchOrder]);

  // An order confirmed or changed by the server no longer needs the on-device "paid" flag.
  const stillConfirming = useMemo(() => {
    const entries = Object.entries(paidOnDevice).filter(([id]) => {
      const order = byId[id];
      return !order || (order.status === 'pending_payment' && order.payment?.status !== 'succeeded');
    });
    return Object.fromEntries(entries);
  }, [paidOnDevice, byId]);

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    const { data, error } = await supabase
      .from('orders')
      .select(`${ORDER_COLUMNS}, delivery:deliveries(${DELIVERY_COLUMNS})`)
      .order('created_at', { ascending: false })
      .range(pagesLoaded * PAGE_SIZE, (pagesLoaded + 1) * PAGE_SIZE - 1);
    setLoadingMore(false);
    if (error) return;
    merge(((data ?? []) as unknown as Row[]).map(toOrder));
    setPagesLoaded((n) => n + 1);
    setHasMore((data?.length ?? 0) === PAGE_SIZE);
  }, [loadingMore, hasMore, pagesLoaded, merge]);

  const value = useMemo<OrdersValue>(() => {
    const orders = Object.values(byId).sort((a, b) => b.created_at.localeCompare(a.created_at));
    return {
      state,
      orders,
      get: (orderId) => byId[orderId],
      refreshing,
      refresh: async (options) => {
        if (state === 'error') setState('loading');
        return refresh(options);
      },
      hasMore,
      loadingMore,
      loadMore,
      fetchOrder,
      paidOnDevice: stillConfirming,
      markPaidOnDevice: (orderId) => setPaidOnDevice((current) => ({ ...current, [orderId]: Date.now() })),
      clearPaidOnDevice: (orderId) =>
        setPaidOnDevice((current) => {
          if (!(orderId in current)) return current;
          const { [orderId]: _removed, ...rest } = current;
          return rest;
        }),
      live,
      onOrderChange: (listener) => {
        listeners.current.add(listener);
        return () => listeners.current.delete(listener);
      },
    };
  }, [byId, state, refreshing, refresh, hasMore, loadingMore, loadMore, fetchOrder, stillConfirming, live]);

  return <OrdersContext.Provider value={value}>{children}</OrdersContext.Provider>;
}

export function useOrders(): OrdersValue {
  const value = useContext(OrdersContext);
  if (!value) throw new Error('useOrders must be used inside OrdersProvider');
  return value;
}
