import { Stack, router, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';

import { DriverProvider, useDriver } from '@/driver/DriverProvider';
import { PermissionPromptProvider } from '@/driver/PermissionPrompt';
import { tappedRecently, onPendingTap, takePendingTap } from '@/driver/push';
import { colors } from '@/theme';
import { stackHeaderOptions } from '@/theme/navigation';

/**
 * Driver screens (UX.md Section 7). The main sections are tabs; delivery details open on top of
 * them.
 */
export default function DriverLayout() {
  return (
    <DriverProvider>
      <PermissionPromptProvider>
        <NotificationTaps />
        <SharingNotificationReturn />
        <Stack screenOptions={{ ...stackHeaderOptions, contentStyle: { backgroundColor: colors.background } }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="delivery/[id]" options={{ title: 'Delivery' }} />
        </Stack>
      </PermissionPromptProvider>
    </DriverProvider>
  );
}

/**
 * Opens the delivery of a tapped notification on top of D1, so back always returns to the
 * delivery list (UX.md Section 3.4).
 */
function NotificationTaps() {
  useEffect(() => {
    const open = () => {
      const deliveryId = takePendingTap();
      if (!deliveryId) return;
      router.navigate('/driver');
      setTimeout(() => router.push({ pathname: '/driver/delivery/[id]', params: { id: deliveryId } }), 0);
    };
    // Waits for the first screen to be in place when the tap started the app.
    const timer = setTimeout(open, 0);
    const unsubscribe = onPendingTap(open);
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, []);
  return null;
}

/**
 * Android shows a permanent "Sharing your location" notification while the driver carries an
 * order (UX.md Section 8.3). It reopens the app without saying which screen to show, so whenever
 * the app returns to the foreground while sharing, it shows D2 when exactly one order is picked up,
 * and D1 otherwise.
 */
function SharingNotificationReturn() {
  const { active } = useDriver();
  const pathname = usePathname();
  const latest = useRef({ pickedUp: [] as string[], pathname });
  useEffect(() => {
    latest.current = { pickedUp: active.filter((d) => d.status === 'picked_up').map((d) => d.id), pathname };
  }, [active, pathname]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let previous = AppState.currentState;
    const subscription = AppState.addEventListener('change', (next) => {
      const cameBack = previous === 'background' && next === 'active';
      previous = next;
      if (!cameBack || latest.current.pickedUp.length === 0) return;
      // A tapped delivery notification arrives just after the app becomes active, and wins.
      setTimeout(() => {
        if (tappedRecently()) return;
        const { pickedUp, pathname: current } = latest.current;
        if (pickedUp.length === 1) {
          const target = `/driver/delivery/${pickedUp[0]}`;
          if (current === target) return;
          router.navigate('/driver');
          setTimeout(() => router.push({ pathname: '/driver/delivery/[id]', params: { id: pickedUp[0] } }), 0);
        } else if (pickedUp.length > 1 && current !== '/driver') {
          router.navigate('/driver');
        }
      }, 300);
    });
    return () => subscription.remove();
  }, []);
  return null;
}
