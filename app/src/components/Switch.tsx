import { Switch as RNSwitch } from 'react-native';

import { colors } from '@/theme';
import type { SwitchProps } from './Switch.types';

/** Fallback for platforms without an Expo UI switch. */
export function Switch({ value, onValueChange, disabled, accessibilityLabel, accessibilityHint, tint = colors.success }: SwitchProps) {
  return (
    <RNSwitch
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      trackColor={{ true: tint }}
    />
  );
}
