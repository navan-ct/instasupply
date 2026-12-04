import { CircularProgressIndicator, Host } from '@expo/ui/jetpack-compose';
import { size as sizeModifier } from '@expo/ui/jetpack-compose/modifiers';
import { View } from 'react-native';

import { colors } from '@/theme';
import type { SpinnerProps } from './Spinner.types';

/** Native indeterminate progress indicator (Compose CircularProgressIndicator). */
export function Spinner({ color = colors.ink, size = 'small', accessibilityLabel }: SpinnerProps) {
  const dp = size === 'large' ? 36 : 20;
  return (
    <View accessible={!!accessibilityLabel} accessibilityLabel={accessibilityLabel} accessibilityRole="progressbar">
      <Host matchContents>
        <CircularProgressIndicator
          color={color}
          trackColor="transparent"
          strokeWidth={size === 'large' ? 3.5 : 2.5}
          modifiers={[sizeModifier(dp, dp)]}
        />
      </Host>
    </View>
  );
}
