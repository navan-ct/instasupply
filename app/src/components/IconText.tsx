import { PixelRatio, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, maxFontSizeMultiplier, spacing, typography, type TypographyVariant } from '@/theme';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

type IconTextProps = {
  icon: IconName;
  children: React.ReactNode;
  variant?: TypographyVariant;
  color?: string;
  iconColor?: string;
  iconSize?: number;
  gap?: number;
  style?: StyleProp<ViewStyle>;
  numberOfLines?: number;
};

/**
 * An icon followed by text, with the icon centred on the first line of the text. Centring the
 * row instead would misplace the icon when the text wraps; aligning the tops would sit it high.
 */
export function IconText({
  icon,
  children,
  variant = 'small',
  color = colors.textSecondary,
  iconColor = color,
  iconSize = 16,
  gap = spacing.xs,
  style,
  numberOfLines,
}: IconTextProps) {
  // The first line grows with the system text size, so the icon's slot grows with it.
  const scale = Math.min(PixelRatio.getFontScale(), maxFontSizeMultiplier);
  const lineHeight = (typography[variant].lineHeight ?? 20) * scale;
  // Letters sit slightly below the middle of their line box, so the icon follows them down.
  const opticalOffset = Math.round((typography[variant].fontSize ?? 14) * scale * 0.08);
  return (
    <View style={[styles.row, { gap }, style]}>
      <View style={[styles.icon, { height: lineHeight, transform: [{ translateY: opticalOffset }] }]}>
        <Icon name={icon} size={iconSize} color={iconColor} />
      </View>
      <Text variant={variant} color={color} style={styles.text} numberOfLines={numberOfLines}>
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  icon: {
    justifyContent: 'center',
  },
  text: {
    flexShrink: 1,
    flexGrow: 1,
  },
});
