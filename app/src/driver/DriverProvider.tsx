import type { RealtimeChannel } from '@supabase/supabase-js';
import { router } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { InAppAlert, type InAppAlertContent } from '@/components';
import { useCatchUp } from '@/hooks/useCatchUp';
import { classifyCommonFailure, isTransportError, type CommonFailure } from '@/lib/errors';
import { orderNumber } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { getLocationAccess, startSharing, stopSharing, type LocationAccess } from './location';
import {
  getNotificationAccess,
  listenForForegroundPushes,
  registerForPush,
  tappedRecently,
  type NotificationAccess,
} from './push';
import { isActiveDelivery, sortActive, sortRecent } from './status';
import type { Delivery, DeliveryEvent, DeliveryItem, DeliveryStatus, DriverStore } from './types';

const DELIVERY_COLUMNS = [
  'id, order_id, driver_id, status, customer_first_name, item_count, distance_km',
  'dropoff_latitude, dropoff_longitude, dropoff_note',
  'created_at, assigned_at, picked_up_at, delivered_at, cancelled_at, updated_at',
].join(', ');

/** The "Recent" list shows the last 20 delivered or cancelled deliveries (UX.md D1). */
const RECENT_LIMIT = 20;
/** How long a new or changed row stays highlighted. */
const HIGHLIGHT_MS = 2500;
/** A delivery assigned within this time is still announced when a reload finds it. */
const RECENT_ASSIGNMENT_MS = 2 * 60_000;
/** How long an in-app alert stays when the driver does not act on it. */
const ALERT_MS = 8000;

const toDelivery = (row: Record<string, unknown>): Delivery =>
  ({ ...row, distance_km: Number(row.distance_km) }) as Delivery;

type LoadState = 'loading' | 'ready' | 'error';
export type LiveState = 'connected' | 'reconnecting';

export type SetOnlineResult = { ok: true } | { ok: false; code: 'active_delivery' | CommonFailure };
export type AdvanceResult =
  | { ok: true; delivery: Delivery }
  | { ok: false; code: 'cancelled' | 'status_changed' | 'not_found' | CommonFailure };

type QueuedAlert = { key: string; deliveryId: string; event: DeliveryEvent; title: string; message: string };

type DriverValue = {
  state: LoadState;
  /** Picked up first, then to pick up; oldest first. */
  active: Delivery[];
  /** Delivered and cancelled, newest first. */
  recent: Delivery[];
  get: (deliveryId: string) => Delivery | undefined;
  refreshing: boolean;
  refresh: (options?: { silent?: boolean }) => Promise<boolean>;
  /** Reloads one delivery. Resolves to null when it does not exist or belongs to another driver. */
  fetchDelivery: (deliveryId: string) => Promise<Delivery | null | 'error'>;
  fetchItems: (orderId: string) => Promise<DeliveryItem[] | null>;
  advance: (deliveryId: string, status: Extract<DeliveryStatus, 'picked_up' | 'delivered'>) => Promise<AdvanceResult>;
  live: LiveState;
  store: DriverStore | null;
  /** Null until the server has answered. */
  online: boolean | null;
  changingOnline: boolean;
  setOnline: (online: boolean) => Promise<SetOnlineResult>;
  /** Deliveries that just arrived or changed, briefly highlighted in the list. */
  highlighted: Set<string>;
  /** D2 reports the delivery it shows, so no alert is shown for it (UX.md Section 8.2). */
  setOpenDelivery: (deliveryId: string | null) => void;
  location: LocationAccess;
  /** False when sharing should run but could not start. */
  sharingFailed: boolean;
  refreshLocationAccess: () => Promise<LocationAccess>;
  notifications: NotificationAccess;
  refreshNotificationAccess: () => Promise<NotificationAccess>;
};

const DriverContext = createContext<DriverValue | null>(null);

/**
 * The driver's deliveries, availability and device state, kept up to date through Realtime
 * (UX.md Sections 4.4 and 7). Also shows in-app alerts for new and cancelled deliveries, and
 * starts or stops location sharing as deliveries are picked up and delivered.
 */
export function DriverProvider({ children }: { children: React.ReactNode }) {
  const { state: auth } = useAuth();
  const userId = auth.status === 'signedIn' && auth.role === 'driver' ? auth.userId : null;

  const [state, setState] = useState<LoadState>('loading');
  const [byId, setById] = useState<Record<string, Delivery>>({});
  const byIdRef = useRef(byId);
  const [refreshing, setRefreshing] = useState(false);
  const [live, setLive] = useState<LiveState>('connected');
  const [store, setStore] = useState<DriverStore | null>(null);
  const [online, setOnlineState] = useState<boolean | null>(null);
  const [changingOnline, setChangingOnline] = useState(false);
  const [highlighted, setHighlighted] = useState<Set<string>>(() => new Set());
  const [location, setLocation] = useState<LocationAccess>({ level: 'none', approximate: false, canAsk: true });
  const [sharingFailed, setSharingFailed] = useState(false);
  const [notifications, setNotifications] = useState<NotificationAccess>({ granted: true, canAsk: true });
  const [alerts, setAlerts] = useState<QueuedAlert[]>([]);
  const loaded = useRef(false);
  const openDelivery = useRef<string | null>(null);
  const seenEvents = useRef(new Set<string>());
  /** Changes whenever the driver changes their availability, so an older reload cannot undo it. */
  const onlineVersion = useRef(0);

  useEffect(() => {
    byIdRef.current = byId;
  }, [byId]);

  const merge = useCallback((deliveries: Delivery[]) => {
    if (deliveries.length === 0) return;
    setById((current) => {
      const next = { ...current };
      for (const d of deliveries) next[d.id] = d;
      byIdRef.current = next;
      return next;
    });
  }, []);

  const highlight = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    setHighlighted((current) => new Set([...current, ...ids]));
    setTimeout(() => {
      setHighlighted((current) => {
        const next = new Set(current);
        ids.forEach((id) => next.delete(id));
        return next;
      });
    }, HIGHLIGHT_MS);
  }, []);

  /** One alert per delivery and event, whether it arrives by push or by Realtime (UX.md Section 8.2). */
  const raiseAlert = useCallback((event: DeliveryEvent, delivery: Delivery) => {
    const key = `${delivery.id}:${event}`;
    if (seenEvents.current.has(key)) return;
    seenEvents.current.add(key);
    if (openDelivery.current === delivery.id) return;
    const number = orderNumber(delivery.order_id);
    const text =
      event === 'assigned'
        ? { title: 'New delivery', message: `Order ${number} for ${delivery.customer_first_name}.` }
        : { title: 'Delivery cancelled', message: `Order ${number} was cancelled. Don't pick it up.` };
    setAlerts((queue) => [...queue.filter((a) => a.deliveryId !== delivery.id), { key, deliveryId: delivery.id, event, ...text }]);
  }, []);

  // --- Loading ---------------------------------------------------------------------------------

  const loadAll = useCallback(async () => {
    if (!userId) return false;
    const versionAtStart = onlineVersion.current;
    const [active, recent, profile, storeRow] = await Promise.all([
      supabase.from('deliveries').select(DELIVERY_COLUMNS).in('status', ['assigned', 'picked_up']),
      supabase
        .from('deliveries')
        .select(DELIVERY_COLUMNS)
        .in('status', ['delivered', 'cancelled'])
        .order('updated_at', { ascending: false })
        .limit(RECENT_LIMIT),
      supabase.from('profiles').select('is_online').eq('id', userId).maybeSingle(),
      supabase.from('store').select('name, address, latitude, longitude').eq('id', 1).maybeSingle(),
    ]);
    const error = active.error ?? recent.error ?? profile.error;
    if (error) return false;

    const rows = [...(active.data ?? []), ...(recent.data ?? [])].map((r) => toDelivery(r as unknown as Record<string, unknown>));
    if (loaded.current) {
      // Catching up: highlight what changed while the app was away.
      const changed = rows.filter((r) => byIdRef.current[r.id]?.status !== r.status);
      highlight(changed.map((r) => r.id));
      // A delivery assigned a moment ago still gets its alert, for example when going online
      // assigns a waiting delivery before Realtime reports it. Older ones were already notified.
      if (!tappedRecently()) {
        changed
          .filter((r) => r.status === 'assigned' && Date.now() - new Date(r.assigned_at ?? 0).getTime() < RECENT_ASSIGNMENT_MS)
          .forEach((r) => raiseAlert('assigned', r));
      }
    } else {
      // Events from before the app opened are not announced again.
      rows.forEach((r) => {
        seenEvents.current.add(`${r.id}:assigned`);
        if (r.status === 'cancelled') seenEvents.current.add(`${r.id}:cancelled`);
      });
    }
    // Active deliveries that are no longer active have changed; keep them as fetched.
    setById((current) => {
      const next: Record<string, Delivery> = {};
      for (const d of Object.values(current)) {
        if (!isActiveDelivery(d)) next[d.id] = d;
      }
      for (const d of rows) next[d.id] = d;
      byIdRef.current = next;
      return next;
    });
    if (onlineVersion.current === versionAtStart) setOnlineState(!!profile.data?.is_online);
    if (storeRow.data) setStore(storeRow.data as DriverStore);
    loaded.current = true;
    setState('ready');
    return true;
  }, [userId, highlight, raiseAlert]);

  const refresh = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent && loaded.current) setRefreshing(true);
      const ok = await loadAll();
      setRefreshing(false);
      if (!ok && !loaded.current) setState('error');
      return ok;
    },
    [loadAll],
  );

  const refreshRef = useRef(refresh);
  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);

  useEffect(() => {
    if (userId) void refreshRef.current();
  }, [userId]);

  const fetchDelivery = useCallback(
    async (deliveryId: string): Promise<Delivery | null | 'error'> => {
      const { data, error } = await supabase.from('deliveries').select(DELIVERY_COLUMNS).eq('id', deliveryId).maybeSingle();
      if (error) return 'error';
      if (!data) return null;
      const delivery = toDelivery(data as unknown as Record<string, unknown>);
      merge([delivery]);
      return delivery;
    },
    [merge],
  );

  const fetchItems = useCallback(async (orderId: string) => {
    const { data, error } = await supabase
      .from('order_items')
      .select('product_id, product_name, quantity')
      .eq('order_id', orderId)
      .order('product_name');
    return error ? null : ((data ?? []) as DeliveryItem[]);
  }, []);

  // --- Live updates ----------------------------------------------------------------------------

  useEffect(() => {
    if (!userId) return;
    let lostConnection = false;
    const channel: RealtimeChannel = supabase
      .channel(`driver-deliveries:${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'deliveries', filter: `driver_id=eq.${userId}` },
        (payload) => {
          const row = payload.new as Record<string, unknown>;
          if (!row?.id) return;
          const delivery = toDelivery(row);
          const previous = byIdRef.current[delivery.id];
          merge([delivery]);
          if (previous?.status !== delivery.status) {
            highlight([delivery.id]);
            if (delivery.status === 'assigned') raiseAlert('assigned', delivery);
            if (delivery.status === 'cancelled' && (!previous || previous.status === 'assigned')) {
              raiseAlert('cancelled', delivery);
            }
          }
        },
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
      void supabase.removeChannel(channel);
    };
  }, [userId, merge, highlight, raiseAlert]);

  // Push notifications received while the app is open become in-app alerts (UX.md Section 8.1).
  useEffect(() => {
    if (!userId) return;
    return listenForForegroundPushes(({ deliveryId, event }) => {
      void fetchDelivery(deliveryId).then((delivery) => {
        if (delivery && delivery !== 'error') {
          highlight([delivery.id]);
          raiseAlert(event, delivery);
        }
      });
    });
  }, [userId, fetchDelivery, highlight, raiseAlert]);

  // Registers this Android device for push notifications after sign-in (UX.md A3, notes).
  useEffect(() => {
    if (!userId) return;
    let cleanup: (() => void) | null = null;
    let cancelled = false;
    void registerForPush().then((unsubscribe) => {
      if (cancelled) unsubscribe();
      else cleanup = unsubscribe;
    });
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [userId]);

  // --- Device state ----------------------------------------------------------------------------

  const refreshLocationAccess = useCallback(async () => {
    const access = await getLocationAccess();
    setLocation(access);
    return access;
  }, []);

  const refreshNotificationAccess = useCallback(async () => {
    const access = await getNotificationAccess();
    setNotifications(access);
    return access;
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refreshLocationAccess();
    void refreshNotificationAccess();
  }, [refreshLocationAccess, refreshNotificationAccess]);

  // Catching up (UX.md Section 4.4), including after the driver returns from Settings.
  useCatchUp(() => {
    void refreshRef.current({ silent: true });
    void refreshLocationAccess();
    void refreshNotificationAccess();
  }, !!userId);

  // Location sharing runs while at least one order is picked up (PLAN.md Section 5.4).
  const carrying = useMemo(() => Object.values(byId).some((d) => d.status === 'picked_up'), [byId]);
  useEffect(() => {
    if (state !== 'ready') return;
    let cancelled = false;
    if (carrying && location.level !== 'none') {
      void startSharing().then((ok) => !cancelled && setSharingFailed(!ok));
    } else {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSharingFailed(false);
      if (!carrying) void stopSharing();
    }
    return () => {
      cancelled = true;
    };
  }, [state, carrying, location.level]);

  // --- Actions ---------------------------------------------------------------------------------

  const setOnline = useCallback(async (next: boolean): Promise<SetOnlineResult> => {
    onlineVersion.current += 1;
    setChangingOnline(true);
    try {
      const { data, error } = await supabase.rpc('set_online', { online: next });
      if (error) {
        if (error.hint === 'active_delivery') {
          setOnlineState(true);
          void refreshRef.current({ silent: true });
          return { ok: false, code: 'active_delivery' };
        }
        return { ok: false, code: isTransportError(error) ? await classifyCommonFailure(error) : 'server' };
      }
      onlineVersion.current += 1;
      setOnlineState(data === true);
      AccessibilityInfo.announceForAccessibility(data ? "You're online" : "You're offline");
      // Waiting deliveries are assigned at once; Realtime brings them in, this is a safety net.
      if (data) setTimeout(() => void refreshRef.current({ silent: true }), 1500);
      return { ok: true };
    } catch (error) {
      return { ok: false, code: await classifyCommonFailure(error) };
    } finally {
      setChangingOnline(false);
    }
  }, []);

  const advance = useCallback(
    async (deliveryId: string, status: 'picked_up' | 'delivered'): Promise<AdvanceResult> => {
      try {
        const { data, error } = await supabase.rpc('advance_delivery', { p_delivery_id: deliveryId, p_status: status });
        if (error) {
          if (error.hint === 'cancelled' || error.hint === 'status_changed' || error.hint === 'not_found') {
            await fetchDelivery(deliveryId);
            return { ok: false, code: error.hint };
          }
          return { ok: false, code: isTransportError(error) ? await classifyCommonFailure(error) : 'server' };
        }
        const delivery = toDelivery(data as unknown as Record<string, unknown>);
        merge([delivery]);
        return { ok: true, delivery };
      } catch (error) {
        return { ok: false, code: await classifyCommonFailure(error) };
      }
    },
    [fetchDelivery, merge],
  );

  // --- In-app alerts ---------------------------------------------------------------------------

  const current = alerts[0] ?? null;
  const dismissAlert = useCallback(() => setAlerts((queue) => queue.slice(1)), []);
  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(dismissAlert, ALERT_MS);
    return () => clearTimeout(timer);
  }, [current, dismissAlert]);

  const alertContent: InAppAlertContent | null = current
    ? {
        key: current.key,
        title: current.title,
        message: current.message,
        icon: current.event === 'assigned' ? 'box' : 'alert',
        tone: current.event === 'cancelled' ? 'danger' : 'default',
        action: {
          label: 'View',
          onPress: () => {
            dismissAlert();
            router.push({ pathname: '/driver/delivery/[id]', params: { id: current.deliveryId } });
          },
        },
      }
    : null;

  const value = useMemo<DriverValue>(() => {
    const all = Object.values(byId);
    return {
      state,
      active: all.filter(isActiveDelivery).sort(sortActive),
      recent: all
        .filter((d) => d.status === 'delivered' || d.status === 'cancelled')
        .sort(sortRecent)
        .slice(0, RECENT_LIMIT),
      get: (id) => byId[id],
      refreshing,
      refresh: async (options) => {
        if (state === 'error') setState('loading');
        return refresh(options);
      },
      fetchDelivery,
      fetchItems,
      advance,
      live,
      store,
      online,
      changingOnline,
      setOnline,
      highlighted,
      setOpenDelivery: (id) => {
        openDelivery.current = id;
        // An alert for the delivery now on screen is no longer needed.
        if (id) setAlerts((queue) => queue.filter((a) => a.deliveryId !== id));
      },
      location,
      sharingFailed,
      refreshLocationAccess,
      notifications,
      refreshNotificationAccess,
    };
  }, [
    byId,
    state,
    refreshing,
    refresh,
    fetchDelivery,
    fetchItems,
    advance,
    live,
    store,
    online,
    changingOnline,
    setOnline,
    highlighted,
    location,
    sharingFailed,
    refreshLocationAccess,
    notifications,
    refreshNotificationAccess,
  ]);

  return (
    <DriverContext.Provider value={value}>
      {children}
      <InAppAlert alert={alertContent} onClose={dismissAlert} />
    </DriverContext.Provider>
  );
}

export function useDriver(): DriverValue {
  const value = useContext(DriverContext);
  if (!value) throw new Error('useDriver must be used inside DriverProvider');
  return value;
}
