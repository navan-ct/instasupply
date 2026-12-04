import { router, useNavigation } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native';

import { useAuth, type ResendError, type VerifyError } from '@/auth/AuthProvider';
import {
  Banner,
  Button,
  CodeField,
  Dialog,
  Eyebrow,
  Icon,
  Screen,
  Text,
  type BannerTone,
  type CodeFieldRef,
} from '@/components';
import { COMMON_MESSAGES } from '@/lib/errors';
import { formatCountdown, maskPhone } from '@/lib/format';
import { colors, radius, spacing } from '@/theme';

const CODE_LENGTH = 6;

type Notice = { tone: BannerTone; message: string } | null;

const VERIFY_MESSAGES: Record<Exclude<VerifyError, 'timedOut'>, string> = {
  wrongCode: "That code isn't right. Check it and try again.",
  codeExpired: 'This code has expired. Tap Resend code to get a new one.',
  tooManyAttempts: 'Too many attempts. Please sign in again later.',
  ...COMMON_MESSAGES,
};

const RESEND_MESSAGES: Record<Exclude<ResendError, 'timedOut'>, string> = {
  codeNotSent: "We couldn't send a code to your phone. Please try again.",
  ...COMMON_MESSAGES,
};

/** A3. Phone code: second sign-in step (UX.md Section 5, A3). */
export default function VerifyScreen() {
  const { state, secondFactor, verifyCode, resendCode, cancelSignIn } = useAuth();

  const codeRef = useRef<CodeFieldRef>(null);
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [locked, setLocked] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [now, setNow] = useState(Date.now());

  // Leaving this screen in any way other than a successful sign-in ends the unfinished sign-in,
  // so back always returns to a clean A2 (UX.md Section 3.4).
  const succeeded = useRef(false);
  const leaving = useRef(false);
  const navigation = useNavigation() as unknown as {
    addListener: (event: 'beforeRemove', callback: () => void) => () => void;
  };
  useEffect(
    () =>
      // Fires when the screen is really removed (back button, back gesture, router.back), not when
      // effects re-run.
      navigation.addListener('beforeRemove', () => {
        leaving.current = true;
        if (!succeeded.current) void cancelSignIn();
      }),
    [navigation, cancelSignIn],
  );

  // This screen needs a pending sign-in. Without one (for example, after a reload), go back.
  const signedOut = state.status === 'signedOut';
  useEffect(() => {
    if (signedOut && !secondFactor && !succeeded.current && !leaving.current) leave();
  }, [signedOut, secondFactor]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const deadline = secondFactor?.deadline ?? 0;
  useEffect(() => {
    if (secondFactor && now >= deadline && !succeeded.current) setTimedOut(true);
  }, [now, deadline, secondFactor]);

  const resendIn = secondFactor ? Math.max(0, secondFactor.resendAvailableAt - now) / 1000 : 0;
  const busy = verifying || resending;

  const leave = () => {
    if (leaving.current) return;
    leaving.current = true;
    void cancelSignIn();
    if (router.canGoBack()) router.back();
    else router.replace('/sign-in');
  };

  const submit = async (value = code) => {
    if (value.length !== CODE_LENGTH || busy || locked || timedOut) return;
    setVerifying(true);
    setNotice(null);
    const result = await verifyCode(value);
    if (result.ok) {
      succeeded.current = true;
      AccessibilityInfo.announceForAccessibility('Signed in');
      return;
    }
    setVerifying(false);
    if (result.error === 'timedOut') {
      setTimedOut(true);
      return;
    }
    if (result.error === 'tooManyAttempts') setLocked(true);
    setNotice({ tone: 'error', message: VERIFY_MESSAGES[result.error] });
    if (result.error === 'wrongCode' || result.error === 'codeExpired') {
      codeRef.current?.clear();
      setCode('');
      setTimeout(() => codeRef.current?.focus(), 50);
    }
  };

  const resend = async () => {
    if (busy || resendIn > 0) return;
    setResending(true);
    setNotice(null);
    const result = await resendCode();
    setResending(false);
    if (result.ok) {
      setNotice({ tone: 'success', message: 'A new code has been sent.' });
      codeRef.current?.clear();
      setCode('');
      codeRef.current?.focus();
      return;
    }
    if (result.error === 'timedOut') setTimedOut(true);
    else setNotice({ tone: 'error', message: RESEND_MESSAGES[result.error] });
  };

  return (
    <Screen>
      <Pressable
        onPress={leave}
        accessibilityRole="button"
        accessibilityLabel="Back to sign in"
        hitSlop={8}
        style={({ pressed }) => [styles.back, pressed && styles.backPressed]}
      >
        <Icon name="arrowLeft" size={18} />
        <Text variant="smallStrong">Back to sign in</Text>
      </Pressable>

      <View style={styles.heading}>
        <View style={styles.badge}>
          <Icon name="phone" size={24} />
        </View>
        <Eyebrow>Security check</Eyebrow>
        <Text variant="display" accessibilityRole="header">
          Enter the code
        </Text>
        <Text variant="body" color={colors.textSecondary}>
          We sent a 6-digit code to{' '}
          <Text variant="bodyStrong" accessibilityLabel={`phone number ending in ${secondFactor?.phone.slice(-4).split('').join(' ') ?? ''}`}>
            {maskPhone(secondFactor?.phone)}
          </Text>
          .
        </Text>
      </View>

      <View style={styles.form}>
        <CodeField
          ref={codeRef}
          length={CODE_LENGTH}
          value={code}
          onChange={(value) => {
            setCode(value);
            if (notice && !locked) setNotice(null);
          }}
          onComplete={(value) => void submit(value)}
          disabled={busy || locked || timedOut}
          invalid={notice?.tone === 'error' && !locked}
          autoFocus
          accessibilityLabel="6-digit code"
        />

        {notice ? <Banner tone={notice.tone} message={notice.message} /> : null}

        {locked ? (
          <Button label="Back to sign in" onPress={leave} />
        ) : (
          <Button
            label="Verify"
            loadingLabel="Verifying…"
            loading={verifying}
            disabled={code.length !== CODE_LENGTH || resending || timedOut}
            onPress={() => void submit()}
            testID="verify-submit"
          />
        )}

        <View style={styles.limit}>
          <Icon name="clock" size={16} color={colors.textMuted} />
          <Text variant="caption" color={colors.textMuted} style={styles.limitText}>
            For your security, enter the code within 5 minutes.
          </Text>
        </View>

        {!locked ? (
          <View style={styles.resend}>
            {resendIn > 0 ? (
              <Text variant="small" color={colors.textMuted} accessibilityLiveRegion="none">
                Resend code in {formatCountdown(resendIn)}
              </Text>
            ) : (
              <Button
                label="Resend code"
                loadingLabel="Sending…"
                variant="text"
                loading={resending}
                disabled={verifying || timedOut}
                onPress={() => void resend()}
              />
            )}
          </View>
        ) : null}
      </View>

      <Dialog
        visible={timedOut}
        title="Sign-in timed out"
        message="For your security, please sign in again."
        actions={[{ label: 'Sign in again', onPress: leave }]}
        onDismiss={leave}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs - 2,
    minHeight: 40,
    paddingHorizontal: spacing.xs,
    marginLeft: -spacing.xs,
    borderRadius: radius.pill,
  },
  backPressed: {
    backgroundColor: colors.surface,
  },
  heading: {
    marginTop: spacing.xl,
    gap: spacing.xs,
  },
  badge: {
    width: 52,
    height: 52,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  form: {
    marginTop: spacing.xl,
    gap: spacing.md + 4,
  },
  limit: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs - 2,
  },
  limitText: {
    flexShrink: 1,
  },
  resend: {
    alignItems: 'center',
    minHeight: 44,
    justifyContent: 'center',
  },
});
