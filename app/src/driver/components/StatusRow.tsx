import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, Text, type IconName } from '@/components';
import { colors, radius, spacing } from '@/theme';

type Tone = 'neutral' | 'success' | 'warning';

type Props = {
  icon: IconName;
  message: string;
  tone?: Tone;
  /** For example "Turn on". */
  action?: { label: string; onPress: () => void };
};

const TONES: Record<Tone, { icon: string; background: string; text: string }> = {
  neutral: { icon: colors.textSecondary, background: colors.surface, text: colors.text },
  success: { icon: colors.success, background: colors.successSurface, text: colors.success },
  warning: { icon: colors.warning, background: colors.warningSurface, text: colors.warning },
};

/** One line about the device: battery, location sharing or notifications (UX.md D1). */
export function StatusRow({ icon, message, tone = 'neutral', action }: Props) {
  const t = TONES[tone];
  return (
    <View style={styles.row} accessibilityLiveRegion="polite">
      <View style={[styles.icon, { backgroundColor: t.background }]}>
        <Icon name={icon} size={18} color={t.icon} />
      </View>
      <Text variant="small" color={tone === 'warning' ? colors.text : colors.text} style={styles.message}>
        {message}
      </Text>
      {action ? (
        <Pressable
          onPress={action.onPress}
          accessibilityRole="button"
          accessibilityLabel={action.label}
          hitSlop={8}
          style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}
        >
          <Text variant="smallStrong">{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 52,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  icon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  message: {
    flex: 1,
  },
  action: {
    minHeight: 34,
    paddingHorizontal: spacing.sm + 2,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    justifyContent: 'center',
  },
  actionPressed: {
    backgroundColor: colors.surface,
  },
});
