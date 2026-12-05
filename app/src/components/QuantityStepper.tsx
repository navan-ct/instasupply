import { Pressable, StyleSheet, View } from 'react-native';

import { colors } from '@/theme';
import { Icon } from './Icon';
import { Text } from './Text';

type QuantityStepperProps = {
  value: number;
  onIncrement: () => void;
  onDecrement: () => void;
  canIncrement: boolean;
  /** Defaults to value > 1. Set to true when "−" at 1 removes the item. */
  canDecrement?: boolean;
  /** Names the product for screen readers: "Drywall Screws". */
  itemName: string;
  size?: 'sm' | 'md';
  disabled?: boolean;
  /** Shows a bin instead of "−" when the next decrement removes the item. */
  removeAtOne?: boolean;
  /** Fills the available width. */
  stretch?: boolean;
};

/** "−  2  +" control. Disabled buttons stay visible, so the limit is clear. */
export function QuantityStepper({
  value,
  onIncrement,
  onDecrement,
  canIncrement,
  canDecrement = value > 1,
  itemName,
  size = 'md',
  disabled = false,
  removeAtOne = false,
  stretch = false,
}: QuantityStepperProps) {
  const height = size === 'sm' ? 36 : 44;
  const removing = removeAtOne && value === 1;
  const decEnabled = canDecrement && !disabled;
  const incEnabled = canIncrement && !disabled;

  return (
    <View
      style={[styles.container, { height, borderRadius: height / 2 }, stretch && styles.stretch]}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={`${itemName}, quantity`}
      accessibilityValue={{ text: String(value) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'increment' && incEnabled) onIncrement();
        if (event.nativeEvent.actionName === 'decrement' && decEnabled) onDecrement();
      }}
    >
      <StepButton
        icon={removing ? 'trash' : 'minus'}
        onPress={onDecrement}
        enabled={decEnabled}
        size={height}
      />
      <Text variant={size === 'sm' ? 'smallStrong' : 'bodyStrong'} style={styles.value}>
        {value}
      </Text>
      <StepButton icon="plus" onPress={onIncrement} enabled={incEnabled} size={height} />
    </View>
  );
}

function StepButton({
  icon,
  onPress,
  enabled,
  size,
}: {
  icon: 'plus' | 'minus' | 'trash';
  onPress: () => void;
  enabled: boolean;
  size: number;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!enabled}
      hitSlop={4}
      importantForAccessibility="no"
      style={({ pressed }) => [
        styles.button,
        { width: size, height: size, borderRadius: size / 2 },
        pressed && enabled && styles.pressed,
      ]}
    >
      <Icon name={icon} size={size > 40 ? 18 : 16} color={enabled ? colors.ink : colors.placeholder} strokeWidth={2.2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    alignSelf: 'flex-start',
  },
  stretch: {
    alignSelf: 'stretch',
    justifyContent: 'space-between',
  },
  button: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    backgroundColor: colors.surfacePressed,
  },
  value: {
    minWidth: 22,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
});
