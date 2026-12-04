import { useNetworkState } from 'expo-network';
import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { colors, spacing } from '@/theme';
import { Icon } from './Icon';
import { Text } from './Text';

const MESSAGE = "You're offline. Information may be out of date.";

/** True when the device has no connection. Unknown is treated as online. */
export function useIsOffline(): boolean {
  const network = useNetworkState();
  return network.isConnected === false || network.isInternetReachable === false;
}

/** Notice shown on signed-in screens while the device is offline (UX.md Section 4.4). */
export function OfflineNotice() {
  const offline = useIsOffline();

  useEffect(() => {
    if (offline) AccessibilityInfo.announceForAccessibility(MESSAGE);
  }, [offline]);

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
});
