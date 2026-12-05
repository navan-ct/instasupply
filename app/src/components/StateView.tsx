import { StyleSheet, View } from 'react-native';

import { colors, radius, spacing } from '@/theme';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

type StateViewProps = {
  icon: IconName;
  title: string;
  message?: string;
  action?: { label: string; onPress: () => void; loading?: boolean };
  tone?: 'neutral' | 'error';
};

/**
 * Empty and error states. Each says why the screen is empty or failed and, when there is one,
 * offers the next step (UX.md Sections 4.2 and 4.3).
 */
export function StateView({ icon, title, message, action, tone = 'neutral' }: StateViewProps) {
  return (
    <View style={styles.container} accessibilityLiveRegion="polite">
      <View style={[styles.badge, tone === 'error' && styles.badgeError]}>
        <Icon name={icon} size={26} color={tone === 'error' ? colors.danger : colors.ink} />
      </View>
      <Text variant="heading" align="center" accessibilityRole={tone === 'error' ? 'alert' : 'text'}>
        {title}
      </Text>
      {message ? (
        <Text variant="body" color={colors.textSecondary} align="center">
          {message}
        </Text>
      ) : null}
      {action ? (
        <Button
          label={action.label}
          variant="secondary"
          loading={action.loading}
          onPress={action.onPress}
          style={styles.action}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xxl,
    paddingHorizontal: spacing.md,
  },
  badge: {
    width: 64,
    height: 64,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  badgeError: {
    backgroundColor: colors.dangerSurface,
  },
  action: {
    marginTop: spacing.md,
    alignSelf: 'center',
    minWidth: 180,
  },
});
