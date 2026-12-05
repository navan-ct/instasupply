import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radius, spacing } from '@/theme';
import { Icon, type IconName } from './Icon';
import { Spinner } from './Spinner';
import { Text } from './Text';

type Variant = 'primary' | 'secondary' | 'text';

export type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: Variant;
  /** `small` is a compact pill for secondary actions inside cards, such as "Directions". */
  size?: 'regular' | 'small';
  /** Optional icon before the label. */
  icon?: IconName;
  disabled?: boolean;
  /** Shows progress and blocks presses. `loadingLabel` replaces the label meanwhile. */
  loading?: boolean;
  loadingLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/**
 * Pill button in the website's style. Primary is solid ink, secondary is outlined, and text is a
 * plain link-style button. A loading button cannot be pressed again (UX.md Section 4.1).
 */
export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'regular',
  icon,
  disabled = false,
  loading = false,
  loadingLabel,
  accessibilityHint,
  style,
  testID,
}: ButtonProps) {
  const inactive = disabled || loading;
  const palette = PALETTES[variant];
  const textColor = disabled && !loading ? palette.disabledText : palette.text;

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={loading && loadingLabel ? loadingLabel : label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      hitSlop={variant === 'text' ? 8 : undefined}
      style={({ pressed }) => [
        styles.base,
        variant === 'text' ? styles.textBase : size === 'small' ? styles.smallBase : styles.solidBase,
        {
          backgroundColor: disabled && !loading ? palette.disabledBackground : palette.background,
          borderColor: disabled && !loading ? palette.disabledBorder : palette.border,
        },
        pressed && !inactive && { backgroundColor: palette.pressedBackground, transform: [{ scale: 0.985 }] },
        style,
      ]}
    >
      <View style={styles.content}>
        {loading && <Spinner color={textColor} />}
        {icon && !loading ? <Icon name={icon} size={size === 'small' ? 16 : 18} color={textColor} /> : null}
        <Text variant={variant === 'text' || size === 'small' ? 'smallStrong' : 'button'} color={textColor} numberOfLines={1}>
          {loading && loadingLabel ? loadingLabel : label}
        </Text>
      </View>
    </Pressable>
  );
}

const PALETTES: Record<
  Variant,
  {
    background: string;
    pressedBackground: string;
    border: string;
    text: string;
    disabledBackground: string;
    disabledBorder: string;
    disabledText: string;
  }
> = {
  primary: {
    background: colors.ink,
    pressedBackground: '#2A2A2A',
    border: colors.ink,
    text: colors.onInk,
    disabledBackground: colors.surfacePressed,
    disabledBorder: colors.surfacePressed,
    disabledText: colors.placeholder,
  },
  secondary: {
    background: colors.background,
    pressedBackground: colors.surface,
    border: colors.borderStrong,
    text: colors.ink,
    disabledBackground: colors.background,
    disabledBorder: colors.border,
    disabledText: colors.placeholder,
  },
  text: {
    background: 'transparent',
    pressedBackground: colors.surface,
    border: 'transparent',
    text: colors.ink,
    disabledBackground: 'transparent',
    disabledBorder: 'transparent',
    disabledText: colors.textMuted,
  },
};

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  solidBase: {
    minHeight: 54,
    paddingHorizontal: spacing.lg,
  },
  smallBase: {
    minHeight: 40,
    paddingHorizontal: spacing.md,
    alignSelf: 'flex-start',
  },
  textBase: {
    minHeight: 44,
    paddingHorizontal: spacing.sm,
    alignSelf: 'center',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
});
