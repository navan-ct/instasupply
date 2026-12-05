import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import {
  Banner,
  Button,
  Card,
  Dialog,
  Divider,
  OfflineNotice,
  Screen,
  SectionTitle,
  Skeleton,
  StateView,
  StatusBadge,
  Text,
  Timeline,
  useIsOffline,
  useToast,
} from '@/components';
import { batteryWarning, readBattery } from '@/driver/battery';
import { DeliveryMap } from '@/driver/components/DeliveryMap';
import { StatusRow } from '@/driver/components/StatusRow';
import { Stop } from '@/driver/components/Stop';
import { openDirections } from '@/driver/directions';
import { useDriver } from '@/driver/DriverProvider';
import { usePermissionPrompt } from '@/driver/PermissionPrompt';
import { DELIVERY_LABEL, DELIVERY_TONE } from '@/driver/status';
import type { Delivery, DeliveryItem } from '@/driver/types';
import { formatClock, formatItemCount, formatKm, formatTime, orderNumber } from '@/lib/format';
import { colors, radius, spacing } from '@/theme';

type Confirm = { kind: 'pickup'; battery: string | null } | { kind: 'deliver' } | null;
type Notice = { tone: 'error' | 'info'; message: string } | null;

/** D2. Delivery details: everything needed to complete one delivery (UX.md D2). */
export default function DeliveryDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const driver = useDriver();
  const { fetchDelivery, fetchItems, setOpenDelivery } = driver;
  const permissions = usePermissionPrompt();
  const offline = useIsOffline();
  const toast = useToast();

  const delivery = driver.get(id);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'missing' | 'error'>(delivery ? 'ready' : 'loading');
  const [items, setItems] = useState<DeliveryItem[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [updating, setUpdating] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  const reload = async () => {
    const result = await fetchDelivery(id);
    if (result === 'error') {
      setLoadState((s) => (s === 'ready' ? s : 'error'));
      return;
    }
    setLoadState(result ? 'ready' : 'missing');
    if (result) {
      const loaded = await fetchItems(result.order_id);
      if (loaded) setItems(loaded);
    }
  };

  // Loads the delivery and its items when the screen opens.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  // No in-app alert is shown for the delivery on screen; the screen itself updates (UX.md Section 8.2).
  useEffect(() => {
    setOpenDelivery(id);
    return () => setOpenDelivery(null);
  }, [id, setOpenDelivery]);

  // A cancellation while the screen is open closes any dialog and is announced (UX.md D2, "Cancelled").
  const status = delivery?.status;
  const previousStatus = useRef(status);
  useEffect(() => {
    const before = previousStatus.current;
    previousStatus.current = status;
    if (!status || !before || before === status) return;
    if (status === 'cancelled') {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setConfirm(null);
      AccessibilityInfo.announceForAccessibility("The customer cancelled this order. Don't pick it up.");
    } else {
      AccessibilityInfo.announceForAccessibility(`Delivery status: ${DELIVERY_LABEL[status]}`);
    }
  }, [status]);

  const onRefresh = async () => {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  };

  const startPickup = async () => {
    setNotice(null);
    // Location for deliveries is asked before each pickup while it is not granted (UX.md Section 9).
    const access = await driver.refreshLocationAccess();
    if (access.level !== 'background') await permissions.askLocation();
    const warning = batteryWarning(await readBattery());
    setConfirm({ kind: 'pickup', battery: warning?.message ?? null });
  };

  const advance = async (next: 'picked_up' | 'delivered') => {
    if (!delivery) return;
    setConfirm(null);
    setUpdating(true);
    setNotice(null);
    const result = await driver.advance(delivery.id, next);
    setUpdating(false);
    if (result.ok) {
      if (next === 'delivered') {
        toast.show({ message: 'Delivery completed.' });
        if (router.canGoBack()) router.back();
        else router.replace('/driver');
        return;
      }
      toast.show({ message: 'Picked up.' });
      return;
    }
    switch (result.code) {
      case 'cancelled':
        setNotice({ tone: 'info', message: "The customer cancelled this order before pickup. Don't pick it up." });
        break;
      case 'status_changed':
      case 'not_found':
        // The screen now shows the current state.
        await reload();
        break;
      default:
        setNotice({ tone: 'error', message: "We couldn't update this delivery. Please try again." });
    }
  };

  if (loadState === 'loading' && !delivery) {
    return (
      <Screen edges={['left', 'right', 'bottom']}>
        <Stack.Screen options={{ title: 'Delivery' }} />
        <View style={styles.skeleton} accessible accessibilityLabel="Loading delivery">
          <Skeleton height={26} width={110} radius={radius.pill} />
          <Skeleton height={28} width="85%" />
          <Skeleton height={220} radius={radius.lg} />
          <Skeleton height={180} radius={radius.lg} />
        </View>
      </Screen>
    );
  }

  if (loadState === 'error' && !delivery) {
    return (
      <Screen edges={['left', 'right', 'bottom']} header={<OfflineNotice />} centered>
        <Stack.Screen options={{ title: 'Delivery' }} />
        <StateView
          icon="alert"
          tone="error"
          title="We couldn't load this delivery"
          message="Check your connection and try again."
          action={{ label: 'Try again', onPress: () => void reload() }}
        />
      </Screen>
    );
  }

  if (!delivery || loadState === 'missing') {
    return (
      <Screen edges={['left', 'right', 'bottom']} centered>
        <Stack.Screen options={{ title: 'Delivery' }} />
        <StateView
          icon="info"
          title="This delivery isn't available"
          action={{ label: 'Back to deliveries', onPress: () => router.navigate('/driver') }}
        />
      </Screen>
    );
  }

  const name = delivery.customer_first_name;
  const storeName = driver.store?.name ?? 'the store';
  const dropoff = { latitude: delivery.dropoff_latitude, longitude: delivery.dropoff_longitude };
  const action =
    delivery.status === 'assigned'
      ? { label: 'Mark as picked up', onPress: () => void startPickup() }
      : delivery.status === 'picked_up'
        ? { label: 'Mark as delivered', onPress: () => setConfirm({ kind: 'deliver' }) }
        : null;

  return (
    <Screen
      edges={['left', 'right', 'bottom']}
      header={<OfflineNotice reconnecting={driver.live === 'reconnecting'} />}
      refreshing={refreshing}
      onRefresh={() => void onRefresh()}
      footer={
        action ? (
          <View>
            <Button
              label={action.label}
              loadingLabel="Updating…"
              loading={updating}
              disabled={offline}
              onPress={action.onPress}
              testID="delivery-primary-action"
            />
            {offline ? (
              <Text variant="caption" color={colors.textMuted} align="center" style={styles.footerNote}>
                Connect to the internet to update this delivery.
              </Text>
            ) : null}
          </View>
        ) : undefined
      }
    >
      <Stack.Screen options={{ title: `Order ${orderNumber(delivery.order_id)}` }} />

      {/* Status */}
      <View style={styles.status} accessibilityLiveRegion="polite">
        <View style={styles.statusTop}>
          <StatusBadge label={DELIVERY_LABEL[delivery.status]} tone={DELIVERY_TONE[delivery.status]} />
          {delivery.assigned_at ? (
            <Text variant="caption" color={colors.textMuted}>
              Assigned {formatTime(delivery.assigned_at)}
            </Text>
          ) : null}
        </View>
        <Text variant="title" accessibilityRole="header">
          {statusHeading(delivery, storeName)}
        </Text>
      </View>

      {notice ? <Banner tone={notice.tone} message={notice.message} style={styles.block} /> : null}

      {delivery.status === 'picked_up' ? (
        <Card padded={false} style={styles.block}>
          {driver.location.level === 'none' || driver.sharingFailed ? (
            <StatusRow
              icon="navigation"
              tone="warning"
              message={`Location sharing is off. ${name} can't see you on the map.`}
              action={{ label: 'Turn on', onPress: () => void permissions.askLocation() }}
            />
          ) : driver.location.level === 'foreground' ? (
            <StatusRow
              icon="navigation"
              tone="warning"
              message={`Sharing your location with ${name} while the app is open. Allow it all the time to keep sharing in the background.`}
              action={{ label: 'Turn on', onPress: () => void permissions.askLocation() }}
            />
          ) : (
            <StatusRow icon="navigation" tone="success" message={`Sharing your location with ${name}.`} />
          )}
        </Card>
      ) : null}

      {/* Map */}
      {driver.store && (delivery.status === 'assigned' || delivery.status === 'picked_up') ? (
        <View style={styles.block}>
          <DeliveryMap store={driver.store} dropoff={dropoff} showsUser={driver.location.level !== 'none'} />
        </View>
      ) : null}

      {/* Route */}
      <Card style={styles.block}>
        <Stop
          icon="store"
          eyebrow="Pickup"
          title={storeName}
          lines={driver.store ? [{ text: driver.store.address }] : []}
          onDirections={
            // Only before pickup: after that, the driver is heading to the drop-off.
            driver.store && delivery.status === 'assigned'
              ? () => void openDirections(driver.store!)
              : undefined
          }
          directionsLabel="Opens directions to the store in your maps app"
        />
        <Divider style={styles.stopDivider} />
        <Stop
          icon="pin"
          eyebrow="Drop-off"
          title={name}
          lines={[
            { text: `${formatKm(delivery.distance_km)} from the store` },
            {
              text: delivery.dropoff_note.trim() || 'No note',
              muted: !delivery.dropoff_note.trim(),
              icon: 'note',
            },
          ]}
          onDirections={
            delivery.status === 'assigned' || delivery.status === 'picked_up'
              ? () => void openDirections(dropoff)
              : undefined
          }
          directionsLabel="Opens directions to the drop-off point in your maps app"
        />
      </Card>

      {/* Items */}
      <View style={styles.section}>
        <SectionTitle trailing={<Text variant="small" color={colors.textSecondary}>{formatItemCount(delivery.item_count)}</Text>}>
          Items
        </SectionTitle>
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
                <View style={styles.item} accessible accessibilityLabel={`${item.quantity} × ${item.product_name}`}>
                  <View style={styles.quantity}>
                    <Text variant="smallStrong" style={styles.quantityText}>
                      {item.quantity}×
                    </Text>
                  </View>
                  <Text variant="body" style={styles.flex} numberOfLines={2}>
                    {item.product_name}
                  </Text>
                </View>
              </View>
            ))
          )}
        </Card>
      </View>

      {/* Timeline */}
      <View style={styles.section}>
        <SectionTitle>Timeline</SectionTitle>
        <Card>
          <Timeline
            steps={[
              { label: 'Assigned', time: delivery.assigned_at ? formatTime(delivery.assigned_at) : null },
              ...(delivery.status === 'cancelled'
                ? [
                    {
                      label: 'Cancelled',
                      time: delivery.cancelled_at ? formatTime(delivery.cancelled_at) : '',
                      tone: 'danger' as const,
                    },
                  ]
                : [
                    { label: 'Picked up', time: delivery.picked_up_at ? formatTime(delivery.picked_up_at) : null },
                    { label: 'Delivered', time: delivery.delivered_at ? formatTime(delivery.delivered_at) : null },
                  ]),
            ]}
          />
        </Card>
      </View>

      <Dialog
        visible={confirm?.kind === 'pickup'}
        title="Mark as picked up?"
        message={[
          `Confirm that you have collected this order. ${name} will be able to follow your location until it is delivered.`,
          confirm?.kind === 'pickup' ? confirm.battery : null,
        ]
          .filter(Boolean)
          .join('\n\n')}
        actions={[
          { label: 'Cancel', role: 'cancel', onPress: () => setConfirm(null) },
          { label: 'Picked up', onPress: () => void advance('picked_up') },
        ]}
        onDismiss={() => setConfirm(null)}
      />
      <Dialog
        visible={confirm?.kind === 'deliver'}
        title="Mark as delivered?"
        message={`Confirm that you have handed this order to ${name}.`}
        actions={[
          { label: 'Cancel', role: 'cancel', onPress: () => setConfirm(null) },
          { label: 'Delivered', onPress: () => void advance('delivered') },
        ]}
        onDismiss={() => setConfirm(null)}
      />
    </Screen>
  );
}

function statusHeading(delivery: Delivery, storeName: string): string {
  switch (delivery.status) {
    case 'assigned':
    case 'unassigned':
      return `Collect this order from ${storeName}.`;
    case 'picked_up':
      return `Deliver this order to ${delivery.customer_first_name}.`;
    case 'delivered':
      return delivery.delivered_at ? `Delivered at ${formatClock(delivery.delivered_at)}.` : 'Delivered.';
    case 'cancelled':
      return "The customer cancelled this order. Don't pick it up.";
  }
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  skeleton: {
    gap: spacing.md,
  },
  status: {
    gap: spacing.sm,
  },
  statusTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  block: {
    marginTop: spacing.lg,
  },
  section: {
    marginTop: spacing.xl,
  },
  stopDivider: {
    marginVertical: spacing.md,
    marginLeft: 52,
  },
  itemsLoading: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  quantity: {
    minWidth: 34,
    height: 28,
    paddingHorizontal: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quantityText: {
    fontVariant: ['tabular-nums'],
  },
  footerNote: {
    marginTop: spacing.xs,
  },
});
