import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { Button, LogoMark, Spinner, Text } from '@/components';
import { colors, layout, spacing } from '@/theme';

/** How long the checks may take before a progress indicator appears. */
const PROGRESS_DELAY_MS = 600;
/** Same size as the native splash image, so the hand-over is not visible. */
const MARK_SIZE = 72;

/** A1. Launch: decides where the user starts (UX.md Section 5, A1). */
export default function LaunchScreen() {
  const { state, bootstrap, signOut } = useAuth();
  const [showProgress, setShowProgress] = useState(false);

  useEffect(() => {
    void SplashScreen.hideAsync();
  }, []);

  // The progress indicator appears only if the checks take longer than a moment.
  const checking = state.status === 'checking';
  useEffect(() => {
    if (!checking) return;
    const timer = setTimeout(() => setShowProgress(true), PROGRESS_DELAY_MS);
    return () => {
      clearTimeout(timer);
      setShowProgress(false);
    };
  }, [checking]);

  const error = state.status === 'launchError' ? state.reason : null;

  return (
    <View style={styles.container}>
      <View style={styles.center}>
        <LogoMark size={MARK_SIZE} />
      </View>

      <View style={styles.below} pointerEvents="box-none">
        {showProgress && !error ? <Spinner size="large" accessibilityLabel="Loading" /> : null}

        {error === 'offline' ? (
          <View style={styles.message} accessibilityLiveRegion="polite">
            <Text variant="heading" align="center">
              {"You're offline"}
            </Text>
            <Text variant="body" color={colors.textSecondary} align="center">
              Connect to the internet to continue.
            </Text>
            <Button label="Try again" onPress={() => void bootstrap()} style={styles.button} />
          </View>
        ) : null}

        {error === 'profile' ? (
          <View style={styles.message} accessibilityLiveRegion="polite">
            <Text variant="heading" align="center">
              {"We couldn't load your account"}
            </Text>
            <Text variant="body" color={colors.textSecondary} align="center">
              Something went wrong on our end. Please try again.
            </Text>
            <Button label="Try again" onPress={() => void bootstrap()} style={styles.button} />
            <Button label="Sign out" variant="text" onPress={() => void signOut()} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  center: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  below: {
    position: 'absolute',
    top: '50%',
    left: 0,
    right: 0,
    marginTop: MARK_SIZE / 2 + spacing.xl,
    alignItems: 'center',
    paddingHorizontal: layout.gutter,
  },
  message: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    gap: spacing.xs,
    alignItems: 'stretch',
  },
  button: {
    marginTop: spacing.md,
  },
});
