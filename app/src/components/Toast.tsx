import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, layout, radius, spacing } from '@/theme';
import { Icon } from './Icon';
import { Text } from './Text';

type ToastOptions = {
  message: string;
  /** An action such as "Undo". The toast stays a little longer when it has one. */
  action?: { label: string; onPress: () => void };
  icon?: 'check' | 'info';
};

type ToastValue = {
  show: (options: ToastOptions) => void;
  /**
   * Keeps toasts out of the way while something more important uses the top of the screen, such as
   * an in-app alert. Hides the current toast, and skips new ones until released.
   */
  hold: (held: boolean) => void;
};

const ToastContext = createContext<ToastValue | null>(null);

const DURATION_MS = 2600;
const DURATION_WITH_ACTION_MS = 5000;

/**
 * Short success messages that disappear on their own (UX.md Section 4.5). They appear at the top,
 * so they never cover the tab bar or a screen's main button.
 */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<(ToastOptions & { key: number }) | null>(null);
  const [progress] = useState(() => new Animated.Value(0));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const held = useRef(false);

  const hide = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    Animated.timing(progress, { toValue: 0, duration: 180, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(
      ({ finished }) => finished && setToast(null),
    );
  }, [progress]);

  const show = useCallback(
    (options: ToastOptions) => {
      if (held.current) return;
      if (timer.current) clearTimeout(timer.current);
      setToast({ ...options, key: Date.now() });
      AccessibilityInfo.announceForAccessibility(options.message);
      progress.setValue(0);
      Animated.spring(progress, { toValue: 1, useNativeDriver: true, damping: 18, stiffness: 220, mass: 0.8 }).start();
      timer.current = setTimeout(hide, options.action ? DURATION_WITH_ACTION_MS : DURATION_MS);
    },
    [progress, hide],
  );

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const hold = useCallback(
    (next: boolean) => {
      held.current = next;
      if (next) hide();
    },
    [hide],
  );

  const value = useMemo(() => ({ show, hold }), [show, hold]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast ? (
        <View pointerEvents="box-none" style={[styles.host, { top: insets.top + spacing.xs }]}>
          <Animated.View
            key={toast.key}
            accessibilityLiveRegion="polite"
            style={[
              styles.toast,
              {
                opacity: progress,
                transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-16, 0] }) }],
              },
            ]}
          >
            <Icon name={toast.icon ?? 'check'} size={18} color={colors.onInk} />
            <Text variant="smallStrong" color={colors.onInk} style={styles.message} numberOfLines={2}>
              {toast.message}
            </Text>
            {toast.action ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={toast.action.label}
                hitSlop={8}
                onPress={() => {
                  toast.action?.onPress();
                  hide();
                }}
                style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}
              >
                <Text variant="smallStrong" color={colors.onInk} style={styles.actionText}>
                  {toast.action.label}
                </Text>
              </Pressable>
            ) : null}
          </Animated.View>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastValue {
  const value = useContext(ToastContext);
  if (!value) throw new Error('useToast must be used inside ToastProvider');
  return value;
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingHorizontal: layout.gutter,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    maxWidth: layout.maxContentWidth,
    minHeight: 48,
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  message: {
    flexShrink: 1,
    paddingRight: spacing.xs,
  },
  action: {
    minHeight: 36,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  actionText: {
    textDecorationLine: 'none',
  },
});
