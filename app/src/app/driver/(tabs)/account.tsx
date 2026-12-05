import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { Banner, Button, Card, DetailRow, Dialog, Divider, Eyebrow, OfflineNotice, Screen, Text, useIsOffline } from '@/components';
import { useDriver } from '@/driver/DriverProvider';
import { stopSharing } from '@/driver/location';
import { unregisterFromPush } from '@/driver/push';
import { maskPhone } from '@/lib/format';
import { colors, spacing } from '@/theme';

type SignOutError = { message: string; deliveryId?: string } | null;

/** D3. Account: the driver's details and sign-out (UX.md D3). */
export default function DriverAccountScreen() {
  const { state, signOut } = useAuth();
  const driver = useDriver();
  const offline = useIsOffline();
  const [confirming, setConfirming] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<SignOutError>(null);

  const profile = state.status === 'signedIn' ? state.profile : null;
  const email = state.status === 'signedIn' ? state.email : null;
  const hasActive = driver.active.length > 0;

  // The driver is set offline and the device's push token removed before the session ends, so a
  // signed-out phone never receives deliveries (PLAN.md Section 5.1).
  const doSignOut = async () => {
    setConfirming(false);
    setSigningOut(true);
    setError(null);
    const result = await driver.setOnline(false);
    if (!result.ok) {
      setSigningOut(false);
      if (result.code === 'active_delivery') {
        await driver.refresh({ silent: true });
        setError({
          message: 'A new delivery was just assigned to you. Complete it before signing out.',
          deliveryId: driver.active[0]?.id,
        });
      } else {
        setError({ message: "We couldn't sign you out. Check your connection and try again." });
      }
      return;
    }
    if (!(await unregisterFromPush())) {
      setSigningOut(false);
      setError({ message: "We couldn't sign you out. Check your connection and try again." });
      return;
    }
    await stopSharing();
    await signOut();
  };

  return (
    <Screen edges={['top', 'left', 'right']} automaticInsets header={<OfflineNotice />}>
      <View style={styles.heading}>
        <Eyebrow>Account</Eyebrow>
        <Text variant="display" accessibilityRole="header">
          {profile ? `Hi, ${profile.first_name}` : 'Account'}
        </Text>
      </View>

      <Card padded={false} style={styles.card}>
        <DetailRow label="Name" value={profile ? `${profile.first_name} ${profile.last_name}` : '—'} />
        <Divider inset={spacing.md} />
        <DetailRow label="Email" value={email ?? '—'} />
        <Divider inset={spacing.md} />
        <DetailRow
          label="Phone number"
          value={profile ? maskPhone(profile.phone) : '—'}
          accessibilityValue={profile ? `ending in ${profile.phone.slice(-4).split('').join(' ')}` : undefined}
        />
        <Divider inset={spacing.md} />
        <DetailRow label="Availability" value={driver.online === null ? '—' : driver.online ? 'Online' : 'Offline'} />
      </Card>

      <Text variant="caption" color={colors.textMuted} style={styles.note}>
        To change your details, contact InstaSupply.
      </Text>

      {error ? (
        <Banner tone="error" message={error.message} style={styles.error}>
          {error.deliveryId ? (
            <Button
              label="View delivery"
              variant="text"
              onPress={() => router.push({ pathname: '/driver/delivery/[id]', params: { id: error.deliveryId! } })}
            />
          ) : null}
        </Banner>
      ) : null}

      <Button
        label="Sign out"
        variant="secondary"
        loading={signingOut}
        loadingLabel="Signing out…"
        disabled={hasActive || offline}
        onPress={() => setConfirming(true)}
        style={styles.signOut}
      />
      {hasActive || offline ? (
        <Text variant="caption" color={colors.textMuted} align="center" style={styles.reason}>
          {hasActive
            ? 'You can sign out after you finish your active deliveries.'
            : 'Connect to the internet to sign out.'}
        </Text>
      ) : null}

      <Text variant="caption" color={colors.placeholder} align="center" style={styles.version}>
        Version {Constants.expoConfig?.version ?? ''}
      </Text>

      <Dialog
        visible={confirming}
        title="Sign out?"
        message="You'll go offline and stop receiving new deliveries."
        actions={[
          { label: 'Cancel', role: 'cancel', onPress: () => setConfirming(false) },
          { label: 'Sign out', role: 'destructive', onPress: () => void doSignOut() },
        ]}
        onDismiss={() => setConfirming(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: {
    gap: spacing.xs,
    paddingTop: spacing.xs,
  },
  card: {
    marginTop: spacing.xl,
  },
  note: {
    marginTop: spacing.sm,
    paddingHorizontal: spacing.xxs,
  },
  error: {
    marginTop: spacing.lg,
  },
  signOut: {
    marginTop: spacing.xl,
  },
  reason: {
    marginTop: spacing.xs,
  },
  version: {
    marginTop: spacing.lg,
  },
});
