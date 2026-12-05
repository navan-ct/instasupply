import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Banner,
  Card,
  Dialog,
  Divider,
  OfflineNotice,
  Screen,
  SectionTitle,
  Skeleton,
  StateView,
  Text,
  useIsOffline,
  useToast,
} from '@/components';
import { batteryWarning, readBattery } from '@/driver/battery';
import { AvailabilityCard } from '@/driver/components/AvailabilityCard';
import { DeliveryRow } from '@/driver/components/DeliveryRow';
import { StatusRow } from '@/driver/components/StatusRow';
import { useDriver } from '@/driver/DriverProvider';
import { markLocationAccessAsked, wasLocationAccessAsked } from '@/driver/location';
import { usePermissionPrompt } from '@/driver/PermissionPrompt';
import { pushSupported, wasNotificationAccessAsked } from '@/driver/push';
import type { Delivery } from '@/driver/types';
import { colors, radius, spacing } from '@/theme';

type BatteryPrompt = { title: string; message: string };

/** D1. Deliveries: availability, battery and every delivery, live (UX.md D1). */
export default function DeliveriesScreen() {
  const driver = useDriver();
  const permissions = usePermissionPrompt();
  const offline = useIsOffline();
  const toast = useToast();

  const [error, setError] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [batteryPrompt, setBatteryPrompt] = useState<BatteryPrompt | null>(null);
  const batteryAnswer = useRef<((goOnline: boolean) => void) | null>(null);

  const hasActive = driver.active.length > 0;
  const pickedUp = driver.active.filter((d) => d.status === 'picked_up');
  const online = driver.online;

  const statusLine = offline
    ? 'Connect to the internet to change your status.'
    : online === null
      ? 'Checking your status…'
      : !online
        ? "You're offline. Go online to receive deliveries."
        : hasActive
          ? 'You can go offline after you finish your active deliveries.'
          : "You're online. New deliveries are assigned to you automatically.";

  const lockedReason = offline
    ? 'Connect to the internet to change your status.'
    : online && hasActive
      ? 'You can go offline after you finish your active deliveries.'
      : null;

  /** D5 when going online: resolves to true to go online anyway. */
  const confirmBattery = (prompt: BatteryPrompt) =>
    new Promise<boolean>((resolve) => {
      batteryAnswer.current = resolve;
      setBatteryPrompt(prompt);
    });
  const answerBattery = (goOnline: boolean) => {
    setBatteryPrompt(null);
    const resolve = batteryAnswer.current;
    batteryAnswer.current = null;
    // Lets the dialog close before anything else appears.
    setTimeout(() => resolve?.(goOnline), 350);
  };

  const goOnline = async () => {
    setPreparing(true);
    try {
      // 1. Battery (D5). The warning informs and never blocks.
      const warning = batteryWarning(await readBattery());
      if (warning && !(await confirmBattery(warning))) return;

      // 2. Notifications, the first time only (Android).
      if (pushSupported && !driver.notifications.granted && !(await wasNotificationAccessAsked())) {
        await permissions.askNotifications();
      }

      // 3. Location for deliveries, the first time the driver goes online.
      const location = await driver.refreshLocationAccess();
      if (location.level !== 'background' && !(await wasLocationAccessAsked())) {
        await markLocationAccessAsked();
        await permissions.askLocation();
      }
    } finally {
      setPreparing(false);
    }

    // 4. Go online.
    const result = await driver.setOnline(true);
    if (result.ok) toast.show({ message: "You're online." });
    else setError("We couldn't change your status. Please try again.");
  };

  const goOffline = async () => {
    const result = await driver.setOnline(false);
    if (result.ok) {
      toast.show({ message: "You're offline." });
      return;
    }
    setError(
      result.code === 'active_delivery'
        ? "You have an active delivery, so you can't go offline yet."
        : "We couldn't change your status. Please try again.",
    );
  };

  const onToggle = (next: boolean) => {
    if (driver.changingOnline || preparing) return;
    setError(null);
    void (next ? goOnline() : goOffline());
  };

  const open = (delivery: Delivery) => router.push({ pathname: '/driver/delivery/[id]', params: { id: delivery.id } });

  const notificationsOff = pushSupported && !driver.notifications.granted;

  const sharingMessage = (() => {
    if (pickedUp.length === 0) return null;
    const who = pickedUp.length === 1 ? pickedUp[0].customer_first_name : `${pickedUp.length} customers`;
    if (driver.location.level === 'none' || driver.sharingFailed) {
      return { tone: 'warning' as const, text: "Location sharing is off. Customers can't see you on the map.", action: true };
    }
    if (driver.location.level === 'foreground') {
      return {
        tone: 'warning' as const,
        text: `Sharing your location with ${who} while the app is open. Allow it all the time to keep sharing in the background.`,
        action: true,
      };
    }
    return { tone: 'success' as const, text: `Sharing your location with ${who}.`, action: false };
  })();

  return (
    <Screen
      edges={['top', 'left', 'right']}
      automaticInsets
      header={<OfflineNotice reconnecting={driver.live === 'reconnecting'} />}
      refreshing={driver.refreshing}
      onRefresh={driver.state === 'ready' ? () => void driver.refresh() : undefined}
    >
      <View style={styles.heading}>
        <Text variant="display" accessibilityRole="header">
          Deliveries
        </Text>
      </View>

      <View style={styles.block}>
        <AvailabilityCard
          online={online}
          changing={driver.changingOnline || preparing}
          lockedReason={lockedReason}
          statusLine={statusLine}
          onChange={onToggle}
        />
        {error ? <Banner tone="error" message={error} style={styles.error} /> : null}
      </View>

      {sharingMessage || notificationsOff ? (
        <Card padded={false} style={styles.block}>
          {sharingMessage ? (
            <StatusRow
              icon="navigation"
              message={sharingMessage.text}
              tone={sharingMessage.tone}
              action={sharingMessage.action ? { label: 'Turn on', onPress: () => void permissions.askLocation() } : undefined}
            />
          ) : null}
          {sharingMessage && notificationsOff ? <Divider inset={spacing.md} /> : null}
          {notificationsOff ? (
            <StatusRow
              icon="bell"
              message="Notifications are off. You won't be alerted about new deliveries when the app is closed."
              tone="warning"
              action={{ label: 'Turn on', onPress: () => void permissions.askNotifications() }}
            />
          ) : null}
        </Card>
      ) : null}

      {driver.state === 'loading' ? (
        <View style={styles.section} accessible accessibilityLabel="Loading deliveries">
          <Skeleton height={20} width={90} style={styles.skeletonTitle} />
          {[0, 1].map((i) => (
            <Skeleton key={i} height={92} radius={radius.lg} style={styles.skeletonRow} />
          ))}
        </View>
      ) : null}

      {driver.state === 'error' ? (
        <StateView
          icon="alert"
          tone="error"
          title="We couldn't load your deliveries"
          message="Check your connection and try again."
          action={{ label: 'Try again', onPress: () => void driver.refresh() }}
        />
      ) : null}

      {driver.state === 'ready' ? (
        <>
          {hasActive ? (
            <View style={styles.section}>
              <SectionTitle trailing={<Count value={driver.active.length} />}>Active</SectionTitle>
              {driver.active.map((delivery, index) => (
                <DeliveryRow
                  key={delivery.id}
                  delivery={delivery}
                  first={index === 0}
                  last={index === driver.active.length - 1}
                  highlighted={driver.highlighted.has(delivery.id)}
                  onPress={() => open(delivery)}
                />
              ))}
            </View>
          ) : (
            <StateView
              icon={online ? 'clock' : 'power'}
              title={online ? 'Waiting for deliveries' : "You're offline"}
              message={
                online
                  ? 'New deliveries will appear here.'
                  : 'Go online to start receiving deliveries.'
              }
            />
          )}

          {driver.recent.length > 0 ? (
            <View style={styles.section}>
              <SectionTitle>Recent</SectionTitle>
              {driver.recent.map((delivery, index) => (
                <DeliveryRow
                  key={delivery.id}
                  delivery={delivery}
                  first={index === 0}
                  last={index === driver.recent.length - 1}
                  highlighted={driver.highlighted.has(delivery.id)}
                  onPress={() => open(delivery)}
                />
              ))}
            </View>
          ) : null}
        </>
      ) : null}

      <Dialog
        visible={!!batteryPrompt}
        title={batteryPrompt?.title ?? ''}
        message={batteryPrompt?.message}
        actions={[
          { label: 'Not now', role: 'cancel', onPress: () => answerBattery(false) },
          { label: 'Go online', onPress: () => answerBattery(true) },
        ]}
        onDismiss={() => answerBattery(false)}
      />
    </Screen>
  );
}

function Count({ value }: { value: number }) {
  return (
    <View style={styles.count} accessibilityLabel={`${value} active`}>
      <Text variant="caption" color={colors.textSecondary} style={styles.countText}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  heading: {
    gap: spacing.xs,
    paddingTop: spacing.xs,
  },
  block: {
    marginTop: spacing.lg,
  },
  error: {
    marginTop: spacing.sm,
  },
  section: {
    marginTop: spacing.xl,
  },
  skeletonTitle: {
    marginBottom: spacing.sm,
  },
  skeletonRow: {
    marginBottom: spacing.sm,
  },
  count: {
    minWidth: 26,
    height: 26,
    paddingHorizontal: spacing.xs,
    borderRadius: 13,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: {
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});

