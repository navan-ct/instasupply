import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { colors } from '@/theme';

export type IconName = 'info' | 'alert' | 'check' | 'clock' | 'wifiOff' | 'arrowLeft' | 'phone';

type IconProps = { name: IconName; size?: number; color?: string };

/** A small set of line icons drawn on a 24-point grid with a 2-point stroke. */
export function Icon({ name, size = 20, color = colors.ink }: IconProps) {
  const stroke = {
    stroke: color,
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none',
  };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
      {name === 'info' && (
        <>
          <Circle cx={12} cy={12} r={9} {...stroke} />
          <Path d="M12 11v5" {...stroke} />
          <Circle cx={12} cy={7.75} r={1.25} fill={color} />
        </>
      )}
      {name === 'alert' && (
        <>
          <Circle cx={12} cy={12} r={9} {...stroke} />
          <Path d="M12 7.5v5" {...stroke} />
          <Circle cx={12} cy={16.25} r={1.25} fill={color} />
        </>
      )}
      {name === 'check' && (
        <>
          <Circle cx={12} cy={12} r={9} {...stroke} />
          <Path d="M8.5 12.25l2.5 2.5 4.75-5" {...stroke} />
        </>
      )}
      {name === 'clock' && (
        <>
          <Circle cx={12} cy={12} r={9} {...stroke} />
          <Path d="M12 7.5V12l3 2" {...stroke} />
        </>
      )}
      {name === 'wifiOff' && (
        <>
          <Path d="M3 3l18 18" {...stroke} />
          <Path d="M8.5 16.5a5 5 0 017 0" {...stroke} />
          <Path d="M5 13a10 10 0 015.2-2.8M19 13a10 10 0 00-2.6-1.9" {...stroke} />
          <Path d="M2 9.5a15 15 0 014.4-2.9M22 9.5A15 15 0 0011 5.05" {...stroke} />
          <Circle cx={12} cy={20} r={1.1} fill={color} />
        </>
      )}
      {name === 'arrowLeft' && <Path d="M19 12H5m6-6l-6 6 6 6" {...stroke} />}
      {name === 'phone' && (
        <>
          <Rect x={6.5} y={2.5} width={11} height={19} rx={2.5} {...stroke} />
          <Path d="M10.5 18.5h3" {...stroke} />
        </>
      )}
    </Svg>
  );
}
