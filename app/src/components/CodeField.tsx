import { Host, TextInput, useNativeState, type TextInputRef } from '@expo/ui';
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { colors, fontFamily, lineHeightFor, radius } from '@/theme';
import { Text } from './Text';
import { useNativeTextSync } from './useNativeTextSync';

export type CodeFieldRef = { focus: () => void; clear: () => void };

type CodeFieldProps = {
  ref?: Ref<CodeFieldRef>;
  length?: number;
  value: string;
  onChange: (code: string) => void;
  /** Called once all digits are entered, so the code can be submitted automatically. */
  onComplete?: (code: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  autoFocus?: boolean;
  accessibilityLabel: string;
};

const BOX_HEIGHT = 58;

/**
 * One-time code entry shown as separate boxes. A single native Expo UI text field sits on top of
 * the boxes, so typing, paste and one-time-code autofill all work as in a normal field.
 */
export function CodeField({
  ref,
  length = 6,
  value,
  onChange,
  onComplete,
  disabled = false,
  invalid = false,
  autoFocus = false,
  accessibilityLabel,
}: CodeFieldProps) {
  const text = useNativeState('');
  const inputRef = useRef<TextInputRef>(null);
  const [focused, setFocused] = useState(false);

  useImperativeHandle(ref, () => ({
    focus: () => inputRef.current?.focus(),
    clear: () => {
      text.set('');
      onChange('');
    },
  }));

  const handleChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, length);
    if (digits !== raw) text.set(digits);
    if (digits === value) return;
    onChange(digits);
    if (digits.length === length) onComplete?.(digits);
  };

  const reportChange = useNativeTextSync(text, handleChange, focused);

  const activeIndex = focused && !disabled ? Math.min(value.length, length - 1) : -1;

  return (
    <View style={styles.container}>
      <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {Array.from({ length }, (_, i) => {
          const char = value[i] ?? '';
          const isActive = i === activeIndex;
          const borderColor = invalid
            ? colors.danger
            : isActive
              ? colors.focus
              : char
                ? colors.borderStrong
                : colors.border;
          return (
            <View
              key={i}
              style={[
                styles.box,
                { borderColor },
                disabled && styles.boxDisabled,
              ]}
            >
              {char ? (
                <Text style={styles.digit} color={disabled ? colors.textMuted : colors.text}>
                  {char}
                </Text>
              ) : isActive ? (
                <Caret />
              ) : null}
              {isActive || invalid ? <View pointerEvents="none" style={[styles.ring, { borderColor }]} /> : null}
            </View>
          );
        })}
      </View>
      <Host style={StyleSheet.absoluteFill}>
        <TextInput
          ref={inputRef}
          value={text}
          onChangeText={reportChange}
          accessibilityLabel={accessibilityLabel}
          keyboardType="number-pad"
          autoComplete="one-time-code"
          autoCorrect={false}
          autoFocus={autoFocus}
          editable={!disabled}
          maxLength={length}
          caretHidden
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={{ width: '100%', height: BOX_HEIGHT }}
          textStyle={{ color: 'transparent', fontFamily: fontFamily.sans, fontSize: 16 }}
        />
      </Host>
    </View>
  );
}

function Caret() {
  const [opacity] = useState(() => new Animated.Value(1));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0, duration: 500, delay: 300, easing: Easing.linear, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 500, easing: Easing.linear, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return <Animated.View style={[styles.caret, { opacity }]} />;
}

const styles = StyleSheet.create({
  container: {
    height: BOX_HEIGHT,
  },
  row: {
    flexDirection: 'row',
    gap: 8,
    height: BOX_HEIGHT,
  },
  box: {
    flex: 1,
    borderWidth: 1,
    borderRadius: radius.md,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Drawn over the border, so the active box never changes size.
  ring: {
    position: 'absolute',
    top: -1,
    left: -1,
    right: -1,
    bottom: -1,
    borderRadius: radius.md,
    borderWidth: 1.5,
  },
  boxDisabled: {
    backgroundColor: colors.surface,
  },
  digit: {
    fontFamily: fontFamily.sans,
    fontSize: 24,
    lineHeight: lineHeightFor(24),
    fontWeight: '700',
  },
  caret: {
    width: 2,
    height: 24,
    borderRadius: 1,
    backgroundColor: colors.ink,
  },
});
