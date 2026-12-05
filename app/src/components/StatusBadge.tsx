import { StyleSheet, View } from 'react-native';

import { colors, radius, spacing } from '@/theme';
import { Text } from './Text';

export type BadgeTone = 'neutral' | 'progress' | 'success' | 'warning' | 'danger';

const TONES: Record<BadgeTone, { background: string; foreground: string; dot: string }> = {
  neutral: { background: colors.surface, foreground: colors.textSecondary, dot: colors.textMuted },
  progress: { background: '#E8F0FE', foreground: '#1B4DB1', dot: '#2F6BEA' },
  success: { background: colors.successSurface, foreground: colors.success, dot: colors.success },
  warning: { background: colors.warningSurface, foreground: colors.warning, dot: '#C98A00' },
  danger: { background: colors.dangerSurface, foreground: colors.danger, dot: colors.danger },
};

/** A status label. The text always carries the meaning; colour only supports it (UX.md Section 4.9). */
export function StatusBadge({ label, tone }: { label: string; tone: BadgeTone }) {
  const t = TONES[tone];
  return (
    <View style={[styles.badge, { backgroundColor: t.background }]}>
      <View style={[styles.dot, { backgroundColor: t.dot }]} />
      <Text variant="caption" color={t.foreground} style={styles.label} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: spacing.xs + 2,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  label: {
    fontWeight: '600',
  },
});
