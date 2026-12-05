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
  | 'multiline'
  | 'numberOfLines'
> & {
  label: string;
  ref?: Ref<TextInputRef>;
  disabled?: boolean;
  /** Marks the field as invalid. The message itself is shown by the form. */
  invalid?: boolean;
  /** Control shown at the end of the field, such as "Show" for a password. */
  trailing?: React.ReactNode;
  /** Shown under the field, such as a character counter. */
  footer?: React.ReactNode;
  /** Visually hides the label (it is still read by screen readers). */
  hideLabel?: boolean;
};

/**
 * Labelled single-line text field. The input itself is Expo UI's native text field (SwiftUI on
 * iOS, Compose on Android), so it keeps platform behaviour such as autofill and secure entry.
 */
export function TextField({
  label,
  ref,
  disabled = false,
  invalid = false,
  trailing,
  footer,
  hideLabel = false,
  ...input
}: TextFieldProps) {
  const [focused, setFocused] = useState(false);
  const handleChangeText = useNativeTextSync(input.value, input.onChangeText, focused);

  const borderColor = invalid ? colors.danger : focused ? colors.focus : colors.border;

  return (
    <View style={styles.wrapper}>
      {hideLabel ? null : (
        <Text variant="label" color={colors.text} nativeID={`${input.testID ?? label}-label`}>
          {label}
        </Text>
      )}
      <View
        style={[
          styles.field,
          // A set height, so switching to secure entry (slightly shorter on iOS) never moves the layout.
          !input.multiline && styles.fieldSingleLine,
          { borderColor },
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
            style={input.multiline ? styles.multiline : styles.input}
            textStyle={{
              fontFamily: fontFamily.sans,
              fontSize: 16,
              fontWeight: '500',
              color: disabled ? colors.textMuted : colors.text,
            }}
          />
        </Host>
        {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
        {/* A thicker ring drawn over the border, so focusing never changes the field's size. */}
        {focused || invalid ? <View pointerEvents="none" style={[styles.ring, { borderColor }]} /> : null}
      </View>
      {footer}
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
    borderWidth: 1,
    backgroundColor: colors.background,
    overflow: 'hidden',
  },
  fieldSingleLine: {
    height: FIELD_HEIGHT,
  },
  ring: {
    position: 'absolute',
    // Covers the 1-point border and adds half a point inside it.
    top: -1,
    left: -1,
    right: -1,
    bottom: -1,
    borderRadius: radius.md,
    borderWidth: 1.5,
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
  multiline: {
    width: '100%' as const,
    minHeight: 96,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
  },
  trailing: {
    paddingRight: spacing.xs,
  },
});
