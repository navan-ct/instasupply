import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { colors, maxFontSizeMultiplier, typography, type TypographyVariant } from '@/theme';

export type TextProps = RNTextProps & {
  variant?: TypographyVariant;
  color?: string;
  align?: 'left' | 'center' | 'right';
};

/** All app text goes through this component, so type styles stay consistent. */
export function Text({ variant = 'body', color = colors.text, align, style, ...rest }: TextProps) {
  return (
    <RNText
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      {...rest}
      style={[typography[variant], { color }, align && { textAlign: align }, style]}
    />
  );
}
