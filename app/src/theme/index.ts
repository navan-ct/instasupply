import { Platform, type TextStyle } from 'react-native';

/**
 * Design tokens, taken from instasupply.ca: near-black ink, neutral greys, a green accent,
 * Plus Jakarta Sans for text and Space Mono for small uppercase labels.
 */
export const colors = {
  ink: '#0A0A0A',
  text: '#0A0A0A',
  textSecondary: '#5E5E5E',
  textMuted: '#767676',
  placeholder: '#9A9A9A',

  background: '#FFFFFF',
  surface: '#F5F5F4',
  surfacePressed: '#ECECEA',
  border: '#E8E8E8',
  borderStrong: '#CFCFCD',
  onInk: '#FFFFFF',

  success: '#17693A',
  successSurface: '#E7F5EC',

  danger: '#B42318',
  dangerSurface: '#FDECEA',

  warning: '#8A5A00',
  warningSurface: '#FCEFD0',

  info: '#0A0A0A',
  infoSurface: '#F2F2F0',

  focus: '#0A0A0A',
} as const;

export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const radius = {
  sm: 10,
  md: 14,
  lg: 20,
  pill: 999,
} as const;

/** Horizontal page margin, and the widest a form column grows on large screens. */
export const layout = {
  gutter: 24,
  maxContentWidth: 440,
} as const;

/** Family names: iOS reads them from the font files; Android uses the names set in app.json. */
export const fontFamily = {
  sans: Platform.select({ ios: 'Plus Jakarta Sans', default: 'PlusJakartaSans' }),
  mono: Platform.select({ ios: 'Space Mono', default: 'SpaceMono' }),
} as const;

type Weight = '400' | '500' | '600' | '700' | '800';

/**
 * The height each font needs to draw its tallest and deepest glyphs, as a multiple of the font
 * size (ascent + descent from the font files). Android sizes each line to exactly `lineHeight`
 * and clips anything outside it, so a smaller line height cuts off descenders such as "g" and
 * "p". iOS draws outside the line, which hides the problem there.
 */
const GLYPH_HEIGHT = { sans: 1.26, mono: 1.481 } as const;

/** The line height to use for a font size: the design value, but never less than the glyphs need. */
export function lineHeightFor(fontSize: number, desired = 0, font: keyof typeof GLYPH_HEIGHT = 'sans'): number {
  return Math.max(desired, Math.ceil(fontSize * GLYPH_HEIGHT[font]));
}

const sans = (fontSize: number, lineHeight: number, fontWeight: Weight, letterSpacing = 0): TextStyle => ({
  fontFamily: fontFamily.sans,
  fontSize,
  lineHeight: lineHeightFor(fontSize, lineHeight),
  fontWeight,
  letterSpacing,
});

export const typography = {
  display: sans(34, 0, '800', -1.2),
  title: sans(24, 0, '800', -0.6),
  heading: sans(18, 24, '700', -0.2),
  body: sans(16, 24, '400'),
  bodyStrong: sans(16, 24, '600'),
  label: sans(14, 20, '600'),
  button: sans(16, 0, '700'),
  small: sans(14, 20, '400'),
  smallStrong: sans(14, 20, '600'),
  caption: sans(13, 18, '500'),
  eyebrow: {
    fontFamily: fontFamily.mono,
    fontSize: 12,
    lineHeight: lineHeightFor(12, 0, 'mono'),
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  } satisfies TextStyle,
} as const;

export type TypographyVariant = keyof typeof typography;

/** Most text follows the system text size; this keeps very large sizes from breaking layouts. */
export const maxFontSizeMultiplier = 2;
