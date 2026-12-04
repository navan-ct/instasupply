import { ActivityIndicator } from 'react-native';

import { colors } from '@/theme';
import type { SpinnerProps } from './Spinner.types';

/** Fallback for platforms without an Expo UI progress view. */
export function Spinner({ color = colors.ink, size = 'small', accessibilityLabel }: SpinnerProps) {
  return <ActivityIndicator color={color} size={size} accessibilityLabel={accessibilityLabel} />;
}
