import { StyleSheet, View } from 'react-native';

import { Spinner, Switch, Text } from '@/components';
import { colors, radius, spacing } from '@/theme';

type Props = {
  online: boolean | null;
  changing: boolean;
  /** The reason the switch cannot be used right now, or null when it can. */
  lockedReason: string | null;
  statusLine: string;
  onChange: (online: boolean) => void;
};

/**
 * The driver's Online/Offline switch with its status line (UX.md D1, "Availability states"). The
 * switch moves only after the server confirms.
 */
export function AvailabilityCard({ online, changing, lockedReason, statusLine, onChange }: Props) {
  const isOnline = online === true;
  const disabled = online === null || changing || lockedReason !== null;
  return (
    <View style={[styles.card, isOnline ? styles.cardOnline : styles.cardOffline]}>
      <View style={styles.row}>
        <View style={[styles.dotHalo, isOnline && styles.dotHaloOnline]}>
          <View style={[styles.dot, isOnline && styles.dotOnline]} />
        </View>
        <View style={styles.text}>
          <Text variant="title" color={isOnline ? colors.onInk : colors.text} accessibilityRole="header">
            {online === null ? 'Availability' : isOnline ? 'Online' : 'Offline'}
          </Text>
        </View>
        {changing ? (
          <View style={styles.spinner}>
            <Spinner color={isOnline ? colors.onInk : colors.ink} accessibilityLabel="Changing your status" />
          </View>
        ) : null}
        <Switch
          value={isOnline}
          onValueChange={onChange}
          disabled={disabled}
          accessibilityLabel="Online"
          accessibilityHint={lockedReason ?? (isOnline ? 'Go offline' : 'Go online to receive deliveries')}
          tint={colors.success}
        />
      </View>
      <Text
        variant="small"
        color={isOnline ? 'rgba(255,255,255,0.78)' : colors.textSecondary}
        style={styles.status}
        accessibilityLiveRegion="polite"
      >
        {statusLine}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    padding: spacing.md,
    paddingTop: spacing.md - 2,
  },
  cardOnline: {
    backgroundColor: colors.ink,
  },
  cardOffline: {
    backgroundColor: colors.surface,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  dotHalo: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(118,118,118,0.16)',
  },
  dotHaloOnline: {
    backgroundColor: 'rgba(52,199,89,0.28)',
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.textMuted,
  },
  dotOnline: {
    backgroundColor: '#34C759',
  },
  text: {
    flex: 1,
  },
  spinner: {
    marginRight: spacing.xxs,
  },
  status: {
    marginTop: spacing.xs,
  },
});
