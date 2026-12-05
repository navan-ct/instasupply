import { Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radius, spacing } from '@/theme';
import { Icon } from './Icon';

type GroupedRowProps = Omit<PressableProps, 'style' | 'children'> & {
  /** The first and last rows of a group get the rounded corners. */
  first: boolean;
  last: boolean;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Shows a chevron, for rows that open another screen. */
  chevron?: boolean;
};

/**
 * One row in a bordered group of rows, as in the order and delivery lists. Rows of a group share
 * their borders, so a list reads as one card.
 */
export function GroupedRow({ first, last, children, style, chevron = true, ...pressable }: GroupedRowProps) {
  return (
    <Pressable
      accessibilityRole="button"
      {...pressable}
      style={({ pressed }) => [
        styles.row,
        first && styles.first,
        last && styles.last,
        !first && styles.joined,
        pressed && styles.pressed,
        style,
      ]}
    >
      <View style={styles.body}>{children}</View>
      {chevron ? <Icon name="chevronRight" size={18} color={colors.textMuted} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md - 2,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  first: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  last: {
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
  },
  joined: {
    borderTopWidth: 0,
  },
  pressed: {
    backgroundColor: colors.surface,
  },
  body: {
    flex: 1,
    gap: 3,
  },
});
