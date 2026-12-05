import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radius, spacing } from '@/theme';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type BannerTone = 'info' | 'error' | 'success' | 'warning';

type BannerProps = {
  tone: BannerTone;
  message: string;
  /** Announces the message to screen readers when it appears or changes. */
  announce?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
};

const TONES: Record<BannerTone, { background: string; foreground: string; icon: IconName }> = {
  info: { background: colors.infoSurface, foreground: colors.info, icon: 'info' },
  error: { background: colors.dangerSurface, foreground: colors.danger, icon: 'alert' },
  success: { background: colors.successSurface, foreground: colors.success, icon: 'check' },
  warning: { background: colors.warningSurface, foreground: colors.warning, icon: 'alert' },
};

/**
 * Inline message close to the action it relates to. The tone is shown by an icon and colour, and
 * the message itself always says what happened (UX.md Section 4.9).
 */
export function Banner({ tone, message, announce = true, style, children }: BannerProps) {
  const t = TONES[tone];

  useEffect(() => {
    if (announce) AccessibilityInfo.announceForAccessibility(message);
  }, [announce, message]);

  return (
    <View
      accessible={!children}
      accessibilityRole={tone === 'error' ? 'alert' : 'text'}
      accessibilityLiveRegion="polite"
      style={[styles.container, { backgroundColor: t.background }, style]}
    >
      <View style={styles.row}>
        <View style={styles.icon}>
          <Icon name={t.icon} size={18} color={t.foreground} />
        </View>
        <Text variant="small" color={tone === 'info' ? colors.text : t.foreground} style={styles.message}>
          {message}
        </Text>
      </View>
      {children ? <View style={styles.actions}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm + 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xs + 2,
  },
  icon: {
    paddingTop: 1,
  },
  message: {
    flex: 1,
  },
  // Text buttons have their own side padding, so they start in line with the message.
  actions: {
    marginTop: spacing.xxs,
    marginBottom: -spacing.xs,
    marginLeft: 28 - spacing.sm,
    flexDirection: 'row',
    gap: spacing.xs,
  },
});
