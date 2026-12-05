import { StyleSheet, View } from 'react-native';

import { colors, spacing } from '@/theme';
import { Text } from './Text';

type DetailRowProps = {
  label: string;
  value: string;
  /** What screen readers say instead of the visible value, for example for a masked number. */
  accessibilityValue?: string;
};

/** "Email ........ olivia@example.com": a label and its value on one row, as in the account screens. */
export function DetailRow({ label, value, accessibilityValue }: DetailRowProps) {
  return (
    <View style={styles.row} accessible accessibilityLabel={`${label}: ${accessibilityValue ?? value}`}>
      <Text variant="small" color={colors.textSecondary}>
        {label}
      </Text>
      <Text variant="bodyStrong" style={styles.value} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: spacing.md,
  },
  value: {
    flexShrink: 1,
    textAlign: 'right',
  },
});
