import { useNativeState, type TextInputRef } from '@expo/ui';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';

import { useAuth, type SignInError } from '@/auth/AuthProvider';
import { Banner, Button, Eyebrow, PasswordField, Screen, Text, TextField, Wordmark } from '@/components';
import { COMMON_MESSAGES } from '@/lib/errors';
import { colors, spacing } from '@/theme';

type FormError = SignInError | 'invalidEmail';

const MESSAGES: Record<FormError, string> = {
  invalidEmail: 'Enter a valid email address.',
  wrongCredentials: 'Email or password is incorrect.',
  tooManyAttempts: 'Too many attempts. Please wait a few minutes and try again.',
  accountUnusable: "This account can't be used to sign in. Please contact InstaSupply.",
  codeNotSent: "We couldn't send a code to your phone. Please try again.",
  ...COMMON_MESSAGES,
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A2. Sign in: first step, with email and password (UX.md Section 5, A2). */
export default function SignInScreen() {
  const { state, secondFactor, signIn } = useAuth();

  const emailState = useNativeState('');
  const passwordState = useNativeState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const passwordRef = useRef<TextInputRef>(null);

  const [submitting, setSubmitting] = useState(false);
  const openCodeScreen = useRef(false);
  useEffect(() => {
    if (secondFactor && openCodeScreen.current) {
      openCodeScreen.current = false;
      router.push('/verify');
    }
  }, [secondFactor]);
  const [error, setError] = useState<FormError | null>(null);

  const sessionEnded = state.status === 'signedOut' && state.notice === 'sessionEnded';
  const canSubmit = email.trim().length > 0 && password.length > 0 && !submitting;

  const submit = async () => {
    // Read the native fields: the React copies can lag behind fast typing or autofill on iOS.
    const currentEmail = emailState.get();
    const currentPassword = passwordState.get();
    if (submitting || !currentEmail.trim() || !currentPassword) return;
    if (!EMAIL_PATTERN.test(currentEmail.trim())) {
      setError('invalidEmail');
      return;
    }
    Keyboard.dismiss();
    setError(null);
    setSubmitting(true);
    const result = await signIn(currentEmail, currentPassword);
    setSubmitting(false);
    if (result.ok) {
      // A3 becomes available once the pending sign-in is stored; the effect below opens it.
      openCodeScreen.current = true;
      return;
    }
    // The email stays; the password is cleared.
    passwordState.set('');
    setPassword('');
    setError(result.error);
  };

  return (
    <Screen>
      <View style={styles.brand}>
        <Wordmark />
      </View>

      <View style={styles.heading}>
        <Eyebrow>Welcome back</Eyebrow>
        <Text variant="display" accessibilityRole="header">
          Sign in
        </Text>
        <Text variant="body" color={colors.textSecondary}>
          Order supplies or manage your deliveries.
        </Text>
      </View>

      {sessionEnded && !error ? (
        <Banner tone="info" message="Your session has ended. Please sign in again." style={styles.notice} />
      ) : null}

      <View style={styles.form}>
        <TextField
          label="Email"
          value={emailState}
          onChangeText={(text) => {
            setEmail(text);
            if (error === 'invalidEmail') setError(null);
          }}
          placeholder="you@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
          disabled={submitting}
          invalid={error === 'invalidEmail' || error === 'wrongCredentials'}
          testID="sign-in-email"
        />
        <PasswordField
          ref={passwordRef}
          label="Password"
          value={passwordState}
          onChangeText={setPassword}
          placeholder="Your password"
          returnKeyType="done"
          onSubmitEditing={() => void submit()}
          disabled={submitting}
          invalid={error === 'wrongCredentials'}
          testID="sign-in-password"
        />

        {error ? <Banner tone="error" message={MESSAGES[error]} /> : null}

        <Button
          label="Sign in"
          loadingLabel="Signing in…"
          loading={submitting}
          disabled={!canSubmit}
          onPress={() => void submit()}
          style={styles.submit}
          testID="sign-in-submit"
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: {
    paddingTop: spacing.xs,
    paddingBottom: spacing.xxl,
  },
  heading: {
    gap: spacing.xs,
  },
  notice: {
    marginTop: spacing.lg,
  },
  form: {
    marginTop: spacing.xl,
    gap: spacing.md + 4,
  },
  submit: {
    marginTop: spacing.xs,
  },
});
