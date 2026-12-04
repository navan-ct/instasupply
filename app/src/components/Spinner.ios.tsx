import { Host, ProgressView } from '@expo/ui/swift-ui';
import { controlSize, tint } from '@expo/ui/swift-ui/modifiers';
import { View } from 'react-native';

import { colors } from '@/theme';
import type { SpinnerProps } from './Spinner.types';

/** Native indeterminate progress indicator (SwiftUI ProgressView). */
export function Spinner({ color = colors.ink, size = 'small', accessibilityLabel }: SpinnerProps) {
  return (
    <View accessible={!!accessibilityLabel} accessibilityLabel={accessibilityLabel} accessibilityRole="progressbar">
      <Host matchContents>
        <ProgressView modifiers={[tint(color), controlSize(size === 'large' ? 'large' : 'regular')]} />
      </Host>
    </View>
  );
}
