import { Host, TextInput, type TextInputProps, type TextInputRef } from '@expo/ui';
import { useState, type Ref } from 'react';
import { StyleSheet, View } from 'react-native';

import { colors, fontFamily, radius, spacing } from '@/theme';
import { Text } from './Text';
import { useNativeTextSync } from './useNativeTextSync';

const FIELD_HEIGHT = 54;

export type TextFieldProps = Pick<
  TextInputProps,
  | 'value'
  | 'onChangeText'
  | 'placeholder'
  | 'keyboardType'
  | 'autoCapitalize'
  | 'autoCorrect'
  | 'autoComplete'
  | 'returnKeyType'
  | 'onSubmitEditing'
  | 'secureTextEntry'
  | 'autoFocus'
  | 'maxLength'
  | 'testID'
> & {
  label: string;
  ref?: Ref<TextInputRef>;
  disabled?: boolean;
  /** Marks the field as invalid. The message itself is shown by the form. */
  invalid?: boolean;
  /** Control shown at the end of the field, such as "Show" for a password. */
  trailing?: React.ReactNode;
};

/**
 * Labelled single-line text field. The input itself is Expo UI's native text field (SwiftUI on
 * iOS, Compose on Android), so it keeps platform behaviour such as autofill and secure entry.
 */
export function TextField({ label, ref, disabled = false, invalid = false, trailing, ...input }: TextFieldProps) {
  const [focused, setFocused] = useState(false);
  const handleChangeText = useNativeTextSync(input.value, input.onChangeText, focused);

  const borderColor = invalid ? colors.danger : focused ? colors.focus : colors.border;

  return (
    <View style={styles.wrapper}>
      <Text variant="label" color={colors.text} nativeID={`${input.testID ?? label}-label`}>
        {label}
      </Text>
      <View
        style={[
          styles.field,
          { borderColor, borderWidth: focused || invalid ? 1.5 : 1 },
          disabled && styles.fieldDisabled,
        ]}
      >
        <Host matchContents={{ vertical: true }} style={styles.host}>
          <TextInput
            {...input}
            ref={ref}
            onChangeText={handleChangeText}
            accessibilityLabel={label}
            editable={!disabled}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholderTextColor={colors.placeholder}
            cursorColor={colors.ink}
            selectionColor={colors.ink}
            style={styles.input}
            textStyle={{
              fontFamily: fontFamily.sans,
              fontSize: 16,
              fontWeight: '500',
              color: disabled ? colors.textMuted : colors.text,
            }}
          />
        </Host>
        {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.xs,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: FIELD_HEIGHT,
    borderRadius: radius.md,
    backgroundColor: colors.background,
    overflow: 'hidden',
  },
  fieldDisabled: {
    backgroundColor: colors.surface,
  },
  host: {
    flex: 1,
  },
  // The field's height comes from the text plus vertical padding, which keeps the text centred
  // on both platforms.
  input: {
    width: '100%' as const,
    paddingHorizontal: spacing.md,
    paddingVertical: 15,
  },
  trailing: {
    paddingRight: spacing.xs,
  },
});
