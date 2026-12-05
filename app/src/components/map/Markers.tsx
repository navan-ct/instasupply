import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { colors } from '@/theme';
import { Icon } from '../Icon';
import { LogoMark } from '../Logo';

/** The store: the InstaSupply mark in a white disc. */
export function StoreMarkerView() {
  return (
    <View style={styles.store}>
      <LogoMark size={20} />
    </View>
  );
}

/** The drop-off point: an ink pin whose tip is at the bottom centre. */
export function DropoffPinView({ size = 44 }: { size?: number }) {
  return (
    <View style={{ width: size, height: size * 1.2, alignItems: 'center' }}>
      <Svg width={size} height={size * 1.2} viewBox="0 0 40 48">
        <Path
          d="M20 46s15-14.2 15-26C35 11.7 28.3 5 20 5S5 11.7 5 20c0 11.8 15 26 15 26z"
          fill={colors.ink}
          stroke={colors.onInk}
          strokeWidth={2.5}
        />
        <Path d="M20 25.5a5.5 5.5 0 100-11 5.5 5.5 0 000 11z" fill={colors.onInk} />
      </Svg>
    </View>
  );
}

/** The driver: a truck in a coloured disc, grey when the position is out of date. */
export function DriverMarkerView({ stale = false }: { stale?: boolean }) {
  return (
    <View style={[styles.driverHalo, stale && styles.driverHaloStale]}>
      <View style={[styles.driver, stale && styles.driverStale]}>
        <Icon name="truck" size={18} color={colors.onInk} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  store: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.ink,
  },
  driverHalo: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(47,107,234,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  driverHaloStale: {
    backgroundColor: 'rgba(118,118,118,0.18)',
  },
  driver: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#2F6BEA',
    borderWidth: 2.5,
    borderColor: colors.onInk,
    alignItems: 'center',
    justifyContent: 'center',
  },
  driverStale: {
    backgroundColor: colors.textMuted,
  },
});
