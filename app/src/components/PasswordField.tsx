import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { colors, radius, spacing } from '@/theme';
import { Text } from './Text';
import { TextField, type TextFieldProps } from './TextField';

type PasswordFieldProps = Omit<TextFieldProps, 'secureTextEntry' | 'trailing' | 'autoComplete'>;

/** Password field, hidden by default, with a "Show" / "Hide" control (UX.md A2). */
export function PasswordField(props: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);

  return (
    <TextField
      {...props}
      secureTextEntry={!visible}
      autoComplete="current-password"
      autoCapitalize="none"
      autoCorrect={false}
      trailing={
        <Pressable
          onPress={() => setVisible((v) => !v)}
          disabled={props.disabled}
          accessibilityRole="button"
          accessibilityLabel={visible ? 'Hide password' : 'Show password'}
          hitSlop={6}
          style={({ pressed }) => [styles.toggle, pressed && styles.togglePressed]}
        >
          <Text variant="smallStrong" color={props.disabled ? colors.textMuted : colors.text}>
            {visible ? 'Hide' : 'Show'}
          </Text>
        </Pressable>
      }
    />
  );
}

const styles = StyleSheet.create({
  toggle: {
    minHeight: 36,
    // Fixed width, so switching between "Show" and "Hide" never resizes the input.
    width: 64,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  togglePressed: {
    backgroundColor: colors.surface,
  },
});
