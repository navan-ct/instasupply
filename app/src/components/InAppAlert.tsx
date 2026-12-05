import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, layout, radius, spacing } from '@/theme';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useToast } from './Toast';

export type InAppAlertContent = {
  /** Changes for each alert, so a new alert replays the entrance. */
  key: string;
  title: string;
  message: string;
  icon?: IconName;
  tone?: 'default' | 'danger';
  action?: { label: string; onPress: () => void };
};

type InAppAlertProps = {
  alert: InAppAlertContent | null;
  onClose: () => void;
};

/**
 * A banner at the top of the screen for live events, such as a new delivery (UX.md Section 8.2).
 * It is announced to screen readers and stays until the user acts on it or closes it.
 */
export function InAppAlert({ alert, onClose }: InAppAlertProps) {
  const insets = useSafeAreaInsets();
  const [progress] = useState(() => new Animated.Value(0));
  const [shown, setShown] = useState<InAppAlertContent | null>(alert);
  const { hold } = useToast();

  if (alert && alert.key !== shown?.key) setShown(alert);

  // The alert and toasts share the top of the screen; the alert wins.
  useEffect(() => {
    hold(!!alert);
    return () => hold(false);
  }, [alert, hold]);

  useEffect(() => {
    if (alert) {
      AccessibilityInfo.announceForAccessibility(`${alert.title}. ${alert.message}`);
      progress.setValue(0);
      Animated.spring(progress, { toValue: 1, useNativeDriver: true, damping: 18, stiffness: 220, mass: 0.8 }).start();
    } else {
      Animated.timing(progress, { toValue: 0, duration: 180, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(
        ({ finished }) => finished && setShown(null),
      );
    }
  }, [alert, progress]);

  if (!shown) return null;
  const danger = shown.tone === 'danger';

  return (
    <View pointerEvents="box-none" style={[styles.host, { top: insets.top + spacing.xs }]}>
      <Animated.View
        accessibilityLiveRegion="assertive"
        accessibilityRole="alert"
        style={[
          styles.alert,
          {
            opacity: progress,
            transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) }],
          },
        ]}
      >
        <View style={[styles.icon, danger && styles.iconDanger]}>
          <Icon name={shown.icon ?? 'bell'} size={20} color={danger ? '#FFB4AB' : colors.onInk} />
        </View>
        <View style={styles.text} accessible accessibilityLabel={`${shown.title}. ${shown.message}`}>
          <Text variant="smallStrong" color={colors.onInk} numberOfLines={1}>
            {shown.title}
          </Text>
          <Text variant="caption" color="rgba(255,255,255,0.74)" numberOfLines={2}>
            {shown.message}
          </Text>
        </View>
        {shown.action ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={shown.action.label}
            hitSlop={6}
            onPress={shown.action.onPress}
            style={({ pressed }) => [styles.action, pressed && styles.pressed]}
          >
            <Text variant="smallStrong" color={colors.ink}>
              {shown.action.label}
            </Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          hitSlop={10}
          onPress={onClose}
          style={({ pressed }) => [styles.close, pressed && styles.pressed]}
        >
          <Icon name="close" size={16} color="rgba(255,255,255,0.7)" />
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    zIndex: 10,
  },
  alert: {
    width: '100%',
    maxWidth: layout.maxContentWidth + spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingLeft: spacing.sm,
    paddingRight: spacing.xs,
    borderRadius: radius.lg,
    backgroundColor: colors.ink,
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconDanger: {
    backgroundColor: 'rgba(180,35,24,0.35)',
  },
  text: {
    flex: 1,
    gap: 1,
  },
  action: {
    minHeight: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.onInk,
    justifyContent: 'center',
  },
  close: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
});
