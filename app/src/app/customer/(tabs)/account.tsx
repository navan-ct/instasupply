import Constants from 'expo-constants';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { Button, Card, Dialog, Divider, Eyebrow, OfflineNotice, Screen, Text } from '@/components';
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
        <Detail label="Name" value={profile ? `${profile.first_name} ${profile.last_name}` : '—'} />
        <Divider inset={spacing.md} />
        <Detail label="Email" value={email ?? '—'} />
        <Divider inset={spacing.md} />
        <Detail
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

function Detail({ label, value, accessibilityValue }: { label: string; value: string; accessibilityValue?: string }) {
  return (
    <View style={styles.detail} accessible accessibilityLabel={`${label}: ${accessibilityValue ?? value}`}>
      <Text variant="small" color={colors.textSecondary}>
        {label}
      </Text>
      <Text variant="bodyStrong" style={styles.detailValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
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
  detail: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: spacing.md,
  },
  detailValue: {
    flexShrink: 1,
    textAlign: 'right',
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
