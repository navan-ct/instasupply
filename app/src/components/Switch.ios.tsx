import { Host, Toggle } from '@expo/ui/swift-ui';
import { labelsHidden, tint as tintModifier, toggleStyle } from '@expo/ui/swift-ui/modifiers';
import { View } from 'react-native';

import { colors } from '@/theme';
import type { SwitchProps } from './Switch.types';

/**
 * Native on/off switch (SwiftUI Toggle). The label is given to screen readers only. A locked
 * switch keeps its colours and is dimmed, because SwiftUI's disabled style turns the thumb grey,
 * which reads poorly on dark backgrounds.
 */
export function Switch({ value, onValueChange, disabled = false, accessibilityLabel, accessibilityHint, tint = colors.success }: SwitchProps) {
  return (
    <View
      pointerEvents={disabled ? 'none' : 'auto'}
      style={disabled ? { opacity: 0.5 } : undefined}
      accessibilityState={{ disabled, checked: value }}
      accessibilityHint={accessibilityHint}
    >
      <Host matchContents>
        <Toggle
          isOn={value}
          label={accessibilityLabel}
          onIsOnChange={(next) => {
            if (!disabled) onValueChange(next);
          }}
          modifiers={[toggleStyle('switch'), labelsHidden(), tintModifier(tint)]}
        />
      </Host>
    </View>
  );
}
