import Constants from 'expo-constants';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { Button, Card, DetailRow, Dialog, Divider, Eyebrow, OfflineNotice, Screen, Text } from '@/components';
import { maskPhone } from '@/lib/format';
import { colors, spacing } from '@/theme';

/** C8. Account: the customer's details and sign-out (UX.md C8). */
export default function AccountScreen() {
  const { state, signOut } = useAuth();
  const [confirming, setConfirming] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const profile = state.status === 'signedIn' ? state.profile : null;
  const email = state.status === 'signedIn' ? state.email : null;

  // Customers' devices hold no push token, so signing out works without a connection.
  const doSignOut = async () => {
    setConfirming(false);
    setSigningOut(true);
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
      </Card>

      <Text variant="caption" color={colors.textMuted} style={styles.note}>
        To change your details, contact InstaSupply.
      </Text>

      <Button
        label="Sign out"
        variant="secondary"
        loading={signingOut}
        loadingLabel="Signing out…"
        onPress={() => setConfirming(true)}
        style={styles.signOut}
      />

      <Text variant="caption" color={colors.placeholder} align="center" style={styles.version}>
        Version {Constants.expoConfig?.version ?? ''}
      </Text>

      <Dialog
        visible={confirming}
        title="Sign out?"
        message="Items in your cart will be removed."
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
  signOut: {
    marginTop: spacing.xl,
  },
  version: {
    marginTop: spacing.lg,
  },
});
