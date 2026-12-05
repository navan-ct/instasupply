import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { isOffline, subscribeToConnectivity } from '@/lib/connectivity';
import { colors, spacing } from '@/theme';
import { Icon } from './Icon';
import { Spinner } from './Spinner';
import { Text } from './Text';

const MESSAGE = "You're offline. Information may be out of date.";

/** True when the device has no connection. Unknown is treated as online. */
export function useIsOffline(): boolean {
  const [offline, setOffline] = useState(isOffline);
  useEffect(() => subscribeToConnectivity(setOffline), []);
  return offline;
}

/**
 * Notice shown on signed-in screens while the device is offline. Screens that depend on live data
 * pass `reconnecting` while the live connection is being restored (UX.md Section 4.4).
 */
export function OfflineNotice({ reconnecting = false }: { reconnecting?: boolean }) {
  const offline = useIsOffline();

  useEffect(() => {
    if (offline) AccessibilityInfo.announceForAccessibility(MESSAGE);
  }, [offline]);

  if (!offline && reconnecting) {
    return (
      <View style={[styles.bar, styles.reconnecting]} accessible accessibilityLiveRegion="polite" accessibilityLabel="Reconnecting">
        <Spinner color={colors.textSecondary} />
        <Text variant="caption" color={colors.textSecondary} style={styles.text}>
          Reconnecting…
        </Text>
      </View>
    );
  }
  if (!offline) return null;
  return (
    <View style={styles.bar} accessible accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Icon name="wifiOff" size={16} color={colors.onInk} />
      <Text variant="caption" color={colors.onInk} style={styles.text}>
        {MESSAGE}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.ink,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
  },
  text: {
    flex: 1,
  },
  reconnecting: {
    backgroundColor: colors.surface,
    paddingVertical: spacing.xs,
  },
});
