import { Host, Switch as ComposeSwitch } from '@expo/ui/jetpack-compose';
import { View } from 'react-native';

import { colors } from '@/theme';
import type { SwitchProps } from './Switch.types';

/** Native on/off switch (Compose Switch), in the app's colours. */
export function Switch({ value, onValueChange, disabled = false, accessibilityLabel, accessibilityHint, tint = colors.success }: SwitchProps) {
  return (
    <View
      accessible
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ checked: value, disabled }}
      onAccessibilityTap={() => !disabled && onValueChange(!value)}
    >
      <Host matchContents>
        <ComposeSwitch
          value={value}
          enabled={!disabled}
          onCheckedChange={onValueChange}
          colors={{
            checkedTrackColor: tint,
            checkedThumbColor: colors.onInk,
            checkedBorderColor: tint,
            uncheckedTrackColor: colors.surfacePressed,
            uncheckedThumbColor: colors.textMuted,
            uncheckedBorderColor: colors.borderStrong,
            // A locked switch keeps its position but is visibly dimmed, as on iOS.
            disabledCheckedTrackColor: `${tint}73`,
            disabledCheckedThumbColor: 'rgba(255,255,255,0.8)',
            disabledCheckedBorderColor: 'transparent',
            disabledUncheckedTrackColor: colors.surface,
            disabledUncheckedThumbColor: colors.placeholder,
            disabledUncheckedBorderColor: colors.border,
          }}
        />
      </Host>
    </View>
  );
}
