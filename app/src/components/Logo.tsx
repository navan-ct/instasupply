import { View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { colors, fontFamily, lineHeightFor } from '@/theme';
import { Text } from './Text';

const ARM = 'M 0 0 C 0 -48 40 -70 70 -58';

type MarkProps = { size?: number; color?: string };

/**
 * The InstaSupply mark: three curved strokes around a dot. The viewBox is fitted to the
 * mark's bounding box, so the mark is optically centred in its frame.
 */
export function LogoMark({ size = 32, color = colors.ink }: MarkProps) {
  return (
    <Svg width={size} height={size} viewBox="-100.6 -78.8 186 186" accessible={false}>
      <G stroke={color} strokeWidth={30} strokeLinecap="round" strokeLinejoin="round" fill="none">
        <Path d={ARM} />
        <Path d={ARM} transform="rotate(120)" />
        <Path d={ARM} transform="rotate(240)" />
      </G>
      <Circle cx={0} cy={0} r={15} fill={color} />
    </Svg>
  );
}

type WordmarkProps = { size?: 'sm' | 'lg'; color?: string };

/** The mark followed by the "InstaSupply" name, as in the website header. */
export function Wordmark({ size = 'sm', color = colors.ink }: WordmarkProps) {
  const markSize = size === 'lg' ? 34 : 24;
  const fontSize = size === 'lg' ? 28 : 19;
  return (
    <View
      accessible
      // Announced by screen readers, but never takes keyboard focus (Android draws a highlight).
      focusable={false}
      accessibilityRole="image"
      accessibilityLabel="InstaSupply"
      style={{ flexDirection: 'row', alignItems: 'center', gap: size === 'lg' ? 10 : 7 }}
    >
      <LogoMark size={markSize} color={color} />
      <Text
        style={{
          fontFamily: fontFamily.sans,
          fontWeight: '800',
          fontSize,
          lineHeight: lineHeightFor(fontSize),
          letterSpacing: -fontSize * 0.04,
          color,
        }}
        maxFontSizeMultiplier={1.4}
      >
        InstaSupply
      </Text>
    </View>
  );
}
