import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider, useAuth } from '@/auth/AuthProvider';
import { ToastProvider } from '@/components';
// Defined at module scope, so background location and notification taps work from a cold start.
import '@/driver/location';
import { clearPendingTap, listenForTaps } from '@/driver/push';
import { colors } from '@/theme';

// The launch screen (A1) hides the native splash once it is drawn in the same place.
void SplashScreen.preventAutoHideAsync();
SplashScreen.setOptions({ fade: true, duration: 200 });

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ToastProvider>
        <AuthProvider>
          <StatusBar style="dark" />
          <RootNavigator />
        </AuthProvider>
      </ToastProvider>
    </SafeAreaProvider>
  );
}

/**
 * Each group of screens is reachable only in its auth state, so a signed-out user cannot open a
 * signed-in screen, and each role sees only its own screens (UX.md Section 3).
 */
function RootNavigator() {
  const { state, secondFactor } = useAuth();
  const launching = state.status === 'checking' || state.status === 'launchError';

  // A tapped delivery notification opens once a driver is signed in (UX.md A1, step 4).
  useEffect(() => listenForTaps(), []);
  const signedInAs = state.status === 'signedIn' ? state.role : null;
  useEffect(() => {
    if (signedInAs === 'customer') clearPendingTap();
  }, [signedInAs]);

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
        animation: 'fade',
      }}
    >
      <Stack.Protected guard={launching}>
        <Stack.Screen name="index" />
      </Stack.Protected>
      <Stack.Protected guard={state.status === 'signedOut'}>
        <Stack.Screen name="sign-in" />
        {/* A3 exists only while a sign-in waits for its phone code, so it is never restored later. */}
        <Stack.Protected guard={secondFactor !== null}>
          <Stack.Screen name="verify" options={{ animation: 'slide_from_right' }} />
        </Stack.Protected>
      </Stack.Protected>
      <Stack.Protected guard={state.status === 'signedIn' && state.role === 'customer'}>
        <Stack.Screen name="customer" />
      </Stack.Protected>
      <Stack.Protected guard={state.status === 'signedIn' && state.role === 'driver'}>
        <Stack.Screen name="driver" />
      </Stack.Protected>
    </Stack>
  );
}
