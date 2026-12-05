import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radius, spacing } from '@/theme';
import { Text } from './Text';

/** Bordered group of related content, as used for details and summaries. */
export function Card({
  children,
  style,
  padded = true,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
}) {
  return <View style={[styles.card, padded && styles.padded, style]}>{children}</View>;
}

export function Divider({ inset = 0, style }: { inset?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.divider, { marginLeft: inset }, style]} />;
}

/** A heading above a group of content. */
export function SectionTitle({ children, trailing }: { children: string; trailing?: React.ReactNode }) {
  return (
    <View style={styles.sectionTitle}>
      <Text variant="heading" accessibilityRole="header">
        {children}
      </Text>
      {trailing}
    </View>
  );
}

type AmountRowProps = {
  label: string;
  value: string;
  detail?: string;
  strong?: boolean;
  /** Read as one item by screen readers. */
  accessibilityLabel?: string;
};

/** "Items subtotal ........ $14.97", with an optional line of detail under the label. */
export function AmountRow({ label, value, detail, strong = false, accessibilityLabel }: AmountRowProps) {
  return (
    <View
      style={styles.amountRow}
      accessible
      accessibilityLabel={accessibilityLabel ?? `${label}: ${value}${detail ? `. ${detail}` : ''}`}
    >
      <View style={styles.amountLabel}>
        <Text variant={strong ? 'bodyStrong' : 'body'} color={strong ? colors.text : colors.textSecondary}>
          {label}
        </Text>
        {detail ? (
          <Text variant="caption" color={colors.textMuted}>
            {detail}
          </Text>
        ) : null}
      </View>
      <Text variant={strong ? 'heading' : 'bodyStrong'} style={styles.amountValue}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  padded: {
    padding: spacing.md,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  sectionTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  amountLabel: {
    flex: 1,
    gap: 2,
  },
  amountValue: {
    fontVariant: ['tabular-nums'],
  },
});
