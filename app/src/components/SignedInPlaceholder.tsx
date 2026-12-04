import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useAuth, type Role } from '@/auth/AuthProvider';
import { maskPhone } from '@/lib/format';
import { colors, radius, spacing } from '@/theme';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { Eyebrow } from './Eyebrow';
import { OfflineNotice } from './OfflineNotice';
import { Screen } from './Screen';
import { Text } from './Text';
import { Wordmark } from './Logo';

const ROLE_LABEL: Record<Role, string> = { customer: 'Customer', driver: 'Driver' };

const SIGN_OUT_MESSAGE: Record<Role, string> = {
  customer: "You'll need to sign in again to place or track orders.",
  driver: "You'll need to sign in again to see your deliveries.",
};

/**
 * Temporary main screen for a signed-in user. It confirms who is signed in and offers sign-out
 * until the role's real screens (C1 Shop, D1 Deliveries) are built.
 */
export function SignedInPlaceholder({ role }: { role: Role }) {
  const { state, signOut } = useAuth();
  const [confirming, setConfirming] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const profile = state.status === 'signedIn' ? state.profile : null;
  const email = state.status === 'signedIn' ? state.email : null;

  const doSignOut = async () => {
    setConfirming(false);
    setSigningOut(true);
    await signOut();
  };

  return (
    <Screen
      header={<OfflineNotice />}
      footer={
        <Button
          label="Sign out"
          variant="secondary"
          loading={signingOut}
          loadingLabel="Signing out…"
          onPress={() => setConfirming(true)}
        />
      }
    >
      <View style={styles.brand}>
        <Wordmark />
      </View>

      <View style={styles.heading}>
        <Eyebrow>{`${ROLE_LABEL[role]} account`}</Eyebrow>
        <Text variant="display" accessibilityRole="header">
          {profile ? `Hi, ${profile.first_name}` : 'Welcome back'}
        </Text>
        <Text variant="body" color={colors.textSecondary}>
          Here are your account details.
        </Text>
      </View>

      <View style={styles.card}>
        <Detail label="Name" value={profile ? `${profile.first_name} ${profile.last_name}` : '—'} />
        <View style={styles.divider} />
        <Detail label="Email" value={email ?? '—'} />
        <View style={styles.divider} />
        <Detail label="Phone number" value={profile ? maskPhone(profile.phone) : '—'} />
        <View style={styles.divider} />
        <Detail label="Role" value={ROLE_LABEL[role]} />
      </View>

      <Text variant="caption" color={colors.textMuted} style={styles.note}>
        To change your details, contact InstaSupply.
      </Text>

      <Dialog
        visible={confirming}
        title="Sign out?"
        message={SIGN_OUT_MESSAGE[role]}
        actions={[
          { label: 'Cancel', role: 'cancel', onPress: () => setConfirming(false) },
          { label: 'Sign out', role: 'destructive', onPress: () => void doSignOut() },
        ]}
        onDismiss={() => setConfirming(false)}
      />
    </Screen>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detail} accessible accessibilityLabel={`${label}: ${value}`}>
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
  brand: {
    paddingTop: spacing.xs,
    paddingBottom: spacing.xxl,
  },
  heading: {
    gap: spacing.xs,
  },
  card: {
    marginTop: spacing.xl,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
  },
  detail: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    minHeight: 56,
  },
  detailValue: {
    flexShrink: 1,
    textAlign: 'right',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  note: {
    marginTop: spacing.sm,
    paddingHorizontal: spacing.xxs,
  },
});
