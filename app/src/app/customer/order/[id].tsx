import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import {
  AmountRow,
  Banner,
  Button,
  Card,
  Dialog,
  Divider,
  Icon,
  MapPreview,
  OfflineNotice,
  Screen,
  SectionTitle,
  Skeleton,
  Spinner,
  StateView,
  StatusBadge,
  Text,
  useIsOffline,
  useToast,
} from '@/components';
import { useCatalog } from '@/customer/CatalogProvider';
import { LiveMap } from '@/customer/components/LiveMap';
import { OrderProgress } from '@/customer/components/OrderProgress';
import { useOrders } from '@/customer/OrdersProvider';
import { pendingPayments } from '@/customer/pendingPayment';
import {
  STATUS_LABEL,
  STATUS_TONE,
  canCancel,
  canPayNow,
  customerStatus,
  refundLine,
  statusExplanation,
  type CustomerStatus,
} from '@/customer/status';
import type { Order, OrderItem } from '@/customer/types';
import { useDriverLocation } from '@/customer/useDriverLocation';
import { usePayment, type PaymentOutcome } from '@/customer/usePayment';
import { useNow } from '@/hooks/useNow';
import { formatAgo, formatKm, formatMoney, formatPlaced, orderNumber } from '@/lib/format';
import { callFunction } from '@/lib/functions';
import { supabase } from '@/lib/supabase';
import { colors, radius, spacing } from '@/theme';

/** After this long without the server's confirmation, the app asks Stripe itself (PLAN.md Section 4.2, step 5). */
const AUTO_SYNC_AFTER_MS = 20_000;
const SLOW_CONFIRMATION_AFTER_MS = 60_000;
/** A driver position older than this is shown as delayed. */
const STALE_LOCATION_MS = 60_000;

type Notice = { tone: 'error' | 'success' | 'info'; message: string } | null;

/** C6. Order details: status, live tracking, items and amounts; pay or cancel (UX.md C6). */
export default function OrderDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const orders = useOrders();
  const { fetchOrder, onOrderChange, clearPaidOnDevice } = orders;
  const { store } = useCatalog();
  const toast = useToast();
  const offline = useIsOffline();
  const payment = usePayment();

  const order = orders.get(id);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'missing' | 'error'>(order ? 'ready' : 'loading');
  const [items, setItems] = useState<OrderItem[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [lastAttemptFailed, setLastAttemptFailed] = useState(false);
  // A new order arrives from the cart with its payment ready (UX.md C3, Actions 3 and 4).
  const [pending] = useState(() => pendingPayments.peek(id));
  const [totalChanged, setTotalChanged] = useState<{ total: number; secret: string } | null>(() =>
    pending?.clientSecret && pending.totalCents !== pending.shownTotalCents
      ? { total: pending.totalCents, secret: pending.clientSecret }
      : null,
  );
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [checking, setChecking] = useState(false);
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);

  const status: CustomerStatus | null = order ? customerStatus(order, !!orders.paidOnDevice[order.id]) : null;
  const now = useNow(1000, !!order && (status === 'awaiting_payment' || status === 'confirming' || status === 'on_the_way'));

  const loadItems = async () => {
    const { data } = await supabase
      .from('order_items')
      .select('product_id, product_name, unit_price_cents, quantity, line_total_cents')
      .eq('order_id', id)
      .order('product_name');
    if (data) setItems(data as OrderItem[]);
  };

  const reload = async () => {
    const result = await fetchOrder(id);
    if (result === 'error') {
      setLoadState((s) => (s === 'ready' ? s : 'error'));
      return;
    }
    setLoadState(result ? 'ready' : 'missing');
    if (result) void loadItems();
  };

  // Loads the order and its items from the server when the screen opens.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Live updates of this order also refresh the screen's own data.
  useEffect(() => onOrderChange((changedId) => changedId === id && setLoadState('ready')), [onOrderChange, id]);

  // One-time message when the server confirms the payment while the screen is open.
  const [seenOrderStatus, setSeenOrderStatus] = useState(order?.status);
  if (order && order.status !== seenOrderStatus) {
    if (seenOrderStatus === 'pending_payment' && order.status !== 'pending_payment') {
      // Any earlier payment message no longer applies.
      setNotice(null);
      setLastAttemptFailed(false);
      if (order.status === 'paid') setPaymentConfirmed(true);
    }
    setSeenOrderStatus(order.status);
  }
  useEffect(() => {
    if (paymentConfirmed) AccessibilityInfo.announceForAccessibility('Thanks, your payment went through.');
  }, [paymentConfirmed]);

  // Announce status changes to screen readers (UX.md Section 4.9).
  const previousStatus = useRef(status);
  useEffect(() => {
    if (status && previousStatus.current && previousStatus.current !== status) {
      AccessibilityInfo.announceForAccessibility(`Order status: ${STATUS_LABEL[status]}`);
    }
    previousStatus.current = status;
  }, [status]);

  const handleOutcome = (outcome: PaymentOutcome) => {
      switch (outcome.kind) {
        case 'completed':
          setNotice(null);
          setLastAttemptFailed(false);
          break;
        case 'failed':
          // A result that arrives after the server confirmed the order is out of date.
          if (orders.get(id)?.status !== 'pending_payment') break;
          setLastAttemptFailed(true);
          setNotice({ tone: 'error', message: "Your payment didn't go through. Please try again or use a different card." });
          break;
        case 'unavailable':
          setNotice({ tone: 'error', message: "We couldn't open the payment form. Please try again." });
          break;
        case 'notPayable':
          setNotice(null);
          break;
        case 'alreadyPaid':
        case 'closed':
          setNotice(null);
          break;
      }
  };

  const paymentStarted = useRef(false);
  useEffect(() => {
    pendingPayments.forget(id);
    // Opens the form once per screen, even if the effect runs again.
    if (paymentStarted.current) return;
    paymentStarted.current = true;
    if (!pending?.clientSecret || pending.totalCents !== pending.shownTotalCents) return;
    const secret = pending.clientSecret;
    // Let the screen finish appearing before the payment form slides up.
    const timer = setTimeout(() => void payment.payNewOrder(id, secret).then(handleOutcome), 350);
    return () => clearTimeout(timer);
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Late confirmation (UX.md C6): ask the server after about 20 seconds, then offer "Check again".
  const [confirmingSince, setConfirmingSince] = useState<number | null>(null);
  if (status === 'confirming' && confirmingSince === null) setConfirmingSince(orders.paidOnDevice[id] ?? now);
  if (status !== 'confirming' && confirmingSince !== null) setConfirmingSince(null);
  const confirmingFor = confirmingSince !== null ? Math.max(0, now - confirmingSince) : 0;
  const autoSynced = useRef(false);
  useEffect(() => {
    if (status !== 'confirming') {
      autoSynced.current = false;
      return;
    }
    if (confirmingFor >= AUTO_SYNC_AFTER_MS && !autoSynced.current) {
      autoSynced.current = true;
      void callFunction('sync-payment', { order_id: id }).then(() => reload());
    }
  }, [status, confirmingFor, id]); // eslint-disable-line react-hooks/exhaustive-deps

  const checkAgain = async () => {
    setChecking(true);
    await callFunction('sync-payment', { order_id: id });
    await reload();
    setChecking(false);
  };

  const payNow = async () => {
    setNotice(null);
    handleOutcome(await payment.payExistingOrder(id));
  };

  const cancelOrder = async () => {
    setConfirmCancel(false);
    setCancelling(true);
    setNotice(null);
    const result = await callFunction<{ status: string }>('cancel-order', { order_id: id });
    await reload();
    setCancelling(false);
    if (result.ok) {
      clearPaidOnDevice(id);
      toast.show({ message: 'Order cancelled' });
      return;
    }
    if (result.code === 'picked_up') {
      const name = (result.details.driver_first_name as string | undefined) ?? 'Your driver';
      setNotice({ tone: 'info', message: `${name} has already picked up this order, so it can't be cancelled.` });
    } else if (result.code === 'order_changed' || result.code === 'not_found') {
      // The screen now shows the current state.
    } else {
      setNotice({ tone: 'error', message: "We couldn't cancel your order. Please try again." });
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  };

  // Driver tracking (UX.md C6, "On the way").
  const onTheWay = status === 'on_the_way';
  const driverLocation = useDriverLocation(order?.delivery?.driver_id, onTheWay);
  const locationAge = driverLocation ? now - new Date(driverLocation.recorded_at).getTime() : null;
  const stale = locationAge !== null && locationAge > STALE_LOCATION_MS;

  if (loadState === 'loading' && !order) {
    return (
      <Screen edges={['left', 'right', 'bottom']}>
        <Stack.Screen options={{ title: 'Order' }} />
        <View style={styles.skeleton} accessible accessibilityLabel="Loading order">
          <Skeleton height={26} width={150} radius={radius.pill} />
          <Skeleton height={28} width="85%" />
          <Skeleton height={6} />
          <Skeleton height={120} radius={radius.lg} />
          <Skeleton height={160} radius={radius.lg} />
        </View>
      </Screen>
    );
  }

  if (loadState === 'error' && !order) {
    return (
      <Screen edges={['left', 'right', 'bottom']} header={<OfflineNotice />} centered>
        <Stack.Screen options={{ title: 'Order' }} />
        <StateView
          icon="alert"
          tone="error"
          title="We couldn't load this order"
          message="Check your connection and try again."
          action={{ label: 'Try again', onPress: () => void reload() }}
        />
      </Screen>
    );
  }

  if (!order || !status || loadState === 'missing') {
    return (
      <Screen edges={['left', 'right', 'bottom']} centered>
        <Stack.Screen options={{ title: 'Order' }} />
        <StateView
          icon="info"
          title="This order isn't available"
          action={{ label: 'Go back', onPress: () => (router.canGoBack() ? router.back() : router.replace('/customer')) }}
        />
      </Screen>
    );
  }

  const driverName = order.delivery?.driver_first_name ?? 'Your driver';
  const timeOver = status === 'awaiting_payment' && now >= new Date(order.payment_due_at).getTime();
  const payable = status === 'awaiting_payment' && canPayNow(order, now);
  const failedBefore = lastAttemptFailed || !!order.payment?.last_payment_failed_at;
  const refundable = order.payment?.status === 'succeeded' || order.status === 'paid';

  return (
    <Screen
      edges={['left', 'right', 'bottom']}
      header={<OfflineNotice reconnecting={orders.live === 'reconnecting'} />}
      refreshing={refreshing}
      onRefresh={() => void onRefresh()}
    >
      <Stack.Screen options={{ title: `Order ${orderNumber(order.id)}` }} />

      <Text variant="small" color={colors.textSecondary}>
        {formatPlaced(order.created_at)}
      </Text>

      {/* Status */}
      <View style={styles.status} accessibilityLiveRegion="polite">
        <StatusBadge label={STATUS_LABEL[status]} tone={STATUS_TONE[status]} />
        <StatusMessage status={status} order={order} confirmingFor={confirmingFor} timeOver={timeOver} />
      </View>

      {paymentConfirmed && order.status === 'paid' ? (
        <Banner tone="success" message="Thanks, your payment went through." style={styles.block} />
      ) : null}
      {notice ? <Banner tone={notice.tone} message={notice.message} style={styles.block} /> : null}

      {status === 'confirming' && confirmingFor >= SLOW_CONFIRMATION_AFTER_MS ? (
        <Button
          label="Check again"
          loadingLabel="Checking…"
          variant="secondary"
          loading={checking}
          disabled={offline}
          onPress={() => void checkAgain()}
          style={styles.block}
        />
      ) : null}

      {/* Pay now (C5) */}
      {payable ? (
        <View style={styles.block}>
          {failedBefore && !notice ? (
            <Text variant="small" color={colors.danger} style={styles.failedAbove}>
              {"Your last payment attempt didn't go through."}
            </Text>
          ) : null}
          <Button
            label={`Pay now · ${formatMoney(order.total_cents)}`}
            loadingLabel="Preparing payment…"
            loading={payment.preparing}
            disabled={offline || cancelling}
            onPress={() => void payNow()}
          />
          {offline ? (
            <Text variant="caption" color={colors.textMuted} align="center" style={styles.failed}>
              Connect to the internet to pay.
            </Text>
          ) : null}
        </View>
      ) : null}

      {status !== 'cancelled' && status !== 'expired' ? (
        <View style={styles.block}>
          <OrderProgress status={status} />
        </View>
      ) : null}

      {/* Live tracking */}
      {onTheWay && store ? (
        <View style={styles.block}>
          <LiveMap
            store={store}
            dropoff={{ latitude: order.dropoff_latitude, longitude: order.dropoff_longitude }}
            driver={driverLocation}
            stale={stale}
            driverName={driverName}
          />
          <View style={styles.tracking} accessibilityLiveRegion="polite">
            {driverLocation ? (
              <>
                <View style={[styles.liveDot, stale && styles.liveDotStale]} />
                <Text variant="small" color={stale ? colors.warning : colors.textSecondary} style={styles.flex}>
                  {stale
                    ? `${driverName}'s location was last updated ${formatAgo(driverLocation.recorded_at, now)}.`
                    : `Updated ${formatAgo(driverLocation.recorded_at, now)}`}
                </Text>
              </>
            ) : (
              <>
                <Spinner color={colors.textSecondary} />
                <Text variant="small" color={colors.textSecondary} style={styles.flex}>
                  {`Waiting for ${driverName}'s location…`}
                </Text>
              </>
            )}
          </View>
        </View>
      ) : null}

      {order.delivery?.driver_first_name && (status === 'driver_assigned' || status === 'on_the_way' || status === 'delivered') ? (
        <View style={styles.driver}>
          <View style={styles.driverIcon}>
            <Icon name="user" size={18} />
          </View>
          <Text variant="body">
            Your driver is <Text variant="bodyStrong">{order.delivery.driver_first_name}</Text>.
          </Text>
        </View>
      ) : null}

      {/* Items */}
      <View style={styles.section}>
        <SectionTitle>{`Items (${order.item_count})`}</SectionTitle>
        <Card padded={false}>
          {items === null ? (
            <View style={styles.itemsLoading}>
              <Skeleton height={16} width="70%" />
              <Skeleton height={16} width="55%" />
            </View>
          ) : (
            items.map((item, index) => (
              <View key={item.product_id}>
                {index > 0 ? <Divider inset={spacing.md} /> : null}
                <View
                  style={styles.item}
                  accessible
                  accessibilityLabel={`${item.quantity} × ${item.product_name}, ${formatMoney(item.line_total_cents)}`}
                >
                  <Text variant="bodyStrong" style={styles.quantity}>
                    {item.quantity}×
                  </Text>
                  <Text variant="body" style={styles.flex} numberOfLines={2}>
                    {item.product_name}
                  </Text>
                  <Text variant="bodyStrong" style={styles.amount}>
                    {formatMoney(item.line_total_cents)}
                  </Text>
                </View>
              </View>
            ))
          )}
        </Card>
      </View>

      {/* Amounts and payment */}
      <View style={styles.section}>
        <SectionTitle>Payment</SectionTitle>
        <Card style={styles.amounts}>
          <AmountRow label="Items subtotal" value={formatMoney(order.items_subtotal_cents)} />
          <AmountRow
            label="Delivery fee"
            value={formatMoney(order.delivery_fee_cents)}
            detail={`${formatKm(order.delivery_distance_km)} from the store`}
          />
          <Divider />
          <AmountRow label="Total" value={formatMoney(order.total_cents)} strong />
          <Divider />
          <View style={styles.paymentRow}>
            <Icon name="card" size={18} color={colors.textSecondary} />
            <Text variant="small" color={colors.textSecondary} style={styles.flex}>
              {status === 'cancelled' || status === 'expired'
                ? refundLine(order)
                : order.status === 'paid' || order.payment?.status === 'succeeded'
                  ? 'Paid by card'
                  : 'Not paid yet'}
            </Text>
          </View>
        </Card>
      </View>

      {/* Drop-off */}
      <View style={styles.section}>
        <SectionTitle>Drop-off</SectionTitle>
        <Card>
          {!onTheWay ? (
            <MapPreview
              dropoff={{ latitude: order.dropoff_latitude, longitude: order.dropoff_longitude }}
              store={store}
            />
          ) : null}
          <View style={[styles.dropoffText, !onTheWay && styles.dropoffTextWithMap]}>
            <Text variant="bodyStrong">{formatKm(order.delivery_distance_km)} from the store</Text>
            <View style={styles.noteRow}>
              <Icon name="note" size={16} color={colors.textMuted} />
              <Text variant="small" color={order.dropoff_note ? colors.text : colors.textMuted} style={styles.flex}>
                {order.dropoff_note || 'No note'}
              </Text>
            </View>
          </View>
        </Card>
      </View>

      {/* Cancel */}
      {status !== 'cancelled' && status !== 'expired' && status !== 'delivered' ? (
        <View style={styles.section}>
          {canCancel(order) ? (
            <Button
              label="Cancel order"
              loadingLabel="Cancelling…"
              variant="secondary"
              loading={cancelling}
              disabled={offline || payment.preparing}
              onPress={() => setConfirmCancel(true)}
            />
          ) : (
            <Text variant="small" color={colors.textMuted} align="center">
              {"This order can't be cancelled because it's already on its way."}
            </Text>
          )}
          {offline && canCancel(order) ? (
            <Text variant="caption" color={colors.textMuted} align="center" style={styles.failed}>
              Connect to the internet to cancel.
            </Text>
          ) : null}
        </View>
      ) : null}

      <Dialog
        visible={confirmCancel}
        title="Cancel this order?"
        message={
          refundable
            ? `You'll get a full refund of ${formatMoney(order.total_cents)}. It usually appears on your statement within 5 to 10 business days.`
            : status === 'confirming'
              ? "If your payment went through, you'll get a full refund."
              : "You haven't been charged for this order."
        }
        actions={[
          { label: 'Keep order', role: 'cancel', onPress: () => setConfirmCancel(false) },
          { label: 'Cancel order', role: 'destructive', onPress: () => void cancelOrder() },
        ]}
        onDismiss={() => setConfirmCancel(false)}
      />

      <Dialog
        visible={!!totalChanged}
        title={`Your total has changed to ${formatMoney(totalChanged?.total ?? order.total_cents)}`}
        message="Prices have changed since you added items to your cart."
        actions={[
          { label: 'Not now', role: 'cancel', onPress: () => setTotalChanged(null) },
          {
            label: 'Continue to payment',
            onPress: () => {
              const secret = totalChanged?.secret;
              setTotalChanged(null);
              if (secret) void payment.payNewOrder(id, secret).then(handleOutcome);
            },
          },
        ]}
        onDismiss={() => setTotalChanged(null)}
      />
    </Screen>
  );
}

function StatusMessage({
  status,
  order,
  confirmingFor,
  timeOver,
}: {
  status: CustomerStatus;
  order: Order;
  confirmingFor: number;
  timeOver: boolean;
}) {
  if (status === 'confirming') {
    const message =
      confirmingFor >= SLOW_CONFIRMATION_AFTER_MS
        ? 'You can leave this page. It will update when your payment is confirmed.'
        : confirmingFor >= AUTO_SYNC_AFTER_MS
          ? 'This is taking a little longer than usual.'
          : 'Confirming your payment…';
    return (
      <View style={styles.confirming}>
        <Spinner color={colors.ink} />
        <Text variant="heading" style={styles.flex}>
          {message}
        </Text>
      </View>
    );
  }
  const heading =
    status === 'awaiting_payment' && timeOver
      ? 'This order can no longer be paid for.'
      : statusExplanation(status, order);
  const detail =
    status === 'under_review'
      ? 'Our team is looking into it. You can also cancel the order for a full refund.'
      : status === 'finding_driver'
        ? "We're finding a driver to pick it up."
        : null;
  return (
    <View style={styles.statusText}>
      <Text variant="heading">{heading}</Text>
      {detail ? (
        <Text variant="body" color={colors.textSecondary}>
          {detail}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  skeleton: {
    gap: spacing.md,
  },
  status: {
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  statusText: {
    gap: spacing.xxs,
  },
  confirming: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  block: {
    marginTop: spacing.lg,
  },
  section: {
    marginTop: spacing.xl,
  },
  failed: {
    marginTop: spacing.xs,
  },
  failedAbove: {
    marginBottom: spacing.sm,
  },
  tracking: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.success,
  },
  liveDotStale: {
    backgroundColor: '#C98A00',
  },
  driver: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  driverIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemsLoading: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  quantity: {
    minWidth: 28,
    fontVariant: ['tabular-nums'],
  },
  amount: {
    fontVariant: ['tabular-nums'],
  },
  amounts: {
    gap: spacing.sm,
  },
  paymentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
  dropoffText: {
    gap: spacing.xs,
  },
  dropoffTextWithMap: {
    marginTop: spacing.sm,
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
});
