import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { colors } from '@/theme';

export type IconName =
  | 'info'
  | 'alert'
  | 'check'
  | 'clock'
  | 'wifiOff'
  | 'arrowLeft'
  | 'phone'
  | 'chevronRight'
  | 'plus'
  | 'minus'
  | 'close'
  | 'bag'
  | 'pin'
  | 'locate'
  | 'store'
  | 'truck'
  | 'note'
  | 'card'
  | 'image'
  | 'trash'
  | 'refresh'
  | 'user'
  | 'battery'
  | 'batteryLow'
  | 'bell'
  | 'directions'
  | 'navigation'
  | 'power'
  | 'box';

type IconProps = { name: IconName; size?: number; color?: string; strokeWidth?: number };

/** A small set of line icons drawn on a 24-point grid with a 2-point stroke. */
export function Icon({ name, size = 20, color = colors.ink, strokeWidth = 2 }: IconProps) {
  const stroke = {
    stroke: color,
    strokeWidth,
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
      {name === 'chevronRight' && <Path d="M9.5 6l6 6-6 6" {...stroke} />}
      {name === 'plus' && <Path d="M12 5.5v13M5.5 12h13" {...stroke} />}
      {name === 'minus' && <Path d="M5.5 12h13" {...stroke} />}
      {name === 'close' && <Path d="M6.5 6.5l11 11M17.5 6.5l-11 11" {...stroke} />}
      {name === 'bag' && (
        <>
          <Path d="M5 8h14l-1 12.5H6L5 8z" {...stroke} />
          <Path d="M9 10.5V7a3 3 0 016 0v3.5" {...stroke} />
        </>
      )}
      {name === 'pin' && (
        <>
          <Path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0113 0c0 5.4-6.5 11-6.5 11z" {...stroke} />
          <Circle cx={12} cy={10} r={2.5} {...stroke} />
        </>
      )}
      {name === 'locate' && (
        <>
          <Circle cx={12} cy={12} r={6.5} {...stroke} />
          <Circle cx={12} cy={12} r={2} fill={color} />
          <Path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" {...stroke} />
        </>
      )}
      {name === 'store' && (
        <>
          <Path d="M4 9.5L5.5 4h13L20 9.5" {...stroke} />
          <Path d="M4 9.5a2.67 2.67 0 005.33 0 2.67 2.67 0 005.34 0 2.67 2.67 0 005.33 0" {...stroke} />
          <Path d="M5.5 12.5V20h13v-7.5M10 20v-4.5h4V20" {...stroke} />
        </>
      )}
      {name === 'truck' && (
        <>
          <Path d="M2.5 6.5h11v9.5h-11zM13.5 10h4l3 3v3h-7" {...stroke} />
          <Circle cx={7} cy={17.5} r={1.75} {...stroke} />
          <Circle cx={17} cy={17.5} r={1.75} {...stroke} />
        </>
      )}
      {name === 'note' && (
        <>
          <Path d="M5 4.5h14v15H5z" {...stroke} />
          <Path d="M8.5 9h7M8.5 12.5h7M8.5 16h4" {...stroke} />
        </>
      )}
      {name === 'card' && (
        <>
          <Rect x={3} y={5.5} width={18} height={13} rx={2.5} {...stroke} />
          <Path d="M3 10h18M7 15h3" {...stroke} />
        </>
      )}
      {name === 'image' && (
        <>
          <Rect x={3.5} y={4.5} width={17} height={15} rx={2.5} {...stroke} />
          <Circle cx={9} cy={9.5} r={1.5} {...stroke} />
          <Path d="M20.5 15.5l-5-5-9 9" {...stroke} />
        </>
      )}
      {name === 'trash' && (
        <>
          <Path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13" {...stroke} />
        </>
      )}
      {name === 'refresh' && (
        <>
          <Path d="M19.5 12a7.5 7.5 0 11-2.2-5.3" {...stroke} />
          <Path d="M19.5 4.5v4h-4" {...stroke} />
        </>
      )}
      {name === 'user' && (
        <>
          <Circle cx={12} cy={8.5} r={3.75} {...stroke} />
          <Path d="M4.5 20a7.5 7.5 0 0115 0" {...stroke} />
        </>
      )}
      {name === 'battery' && (
        <>
          <Rect x={2.5} y={7} width={17} height={10} rx={2.5} {...stroke} />
          <Path d="M22 10.5v3" {...stroke} />
          <Path d="M6 10.5v3M9.5 10.5v3M13 10.5v3" {...stroke} />
        </>
      )}
      {name === 'batteryLow' && (
        <>
          <Rect x={2.5} y={7} width={17} height={10} rx={2.5} {...stroke} />
          <Path d="M22 10.5v3" {...stroke} />
          <Path d="M6 10.5v3" {...stroke} />
        </>
      )}
      {name === 'bell' && (
        <>
          <Path d="M6 16.5V11a6 6 0 0112 0v5.5l1.5 1.5h-15L6 16.5z" {...stroke} />
          <Path d="M10 20.5a2.2 2.2 0 004 0" {...stroke} />
        </>
      )}
      {name === 'directions' && (
        <>
          <Path d="M12 2.75L21.25 12 12 21.25 2.75 12z" {...stroke} />
          <Path d="M9.5 14.5v-2a1.5 1.5 0 011.5-1.5h4M13.5 9l2 2-2 2" {...stroke} />
        </>
      )}
      {name === 'navigation' && <Path d="M4 11.5L20 4l-7.5 16-1.75-6.75L4 11.5z" {...stroke} />}
      {name === 'power' && (
        <>
          <Path d="M12 3.5V11" {...stroke} />
          <Path d="M7.2 6.5a7.5 7.5 0 109.6 0" {...stroke} />
        </>
      )}
      {name === 'box' && (
        <>
          <Path d="M3.5 7.5L12 3.5l8.5 4v9L12 20.5l-8.5-4z" {...stroke} />
          <Path d="M3.5 7.5L12 11.5l8.5-4M12 11.5v9" {...stroke} />
        </>
      )}
    </Svg>
  );
}
