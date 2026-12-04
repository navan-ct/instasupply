import { colors } from '@/theme';
import { Text } from './Text';

/** Small uppercase label in Space Mono, as used above headings on instasupply.ca. */
export function Eyebrow({ children, color = colors.textMuted }: { children: string; color?: string }) {
  return (
    <Text variant="eyebrow" color={color} accessibilityRole="text">
      {children}
    </Text>
  );
}
