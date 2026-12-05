import { StyleSheet, View } from 'react-native';

import { Button, Eyebrow, Icon, IconText, Text, type IconName } from '@/components';
import { colors, spacing } from '@/theme';

type Props = {
  icon: IconName;
  eyebrow: string;
  title: string;
  lines: { text: string; muted?: boolean; icon?: IconName }[];
  onDirections?: () => void;
  directionsLabel: string;
};

/** A stop on the delivery route: the store or the drop-off point, with directions (UX.md D2). */
export function Stop({ icon, eyebrow, title, lines, onDirections, directionsLabel }: Props) {
  return (
    <View style={styles.stop}>
      <View style={styles.icon}>
        <Icon name={icon} size={20} />
      </View>
      <View style={styles.body}>
        <Eyebrow>{eyebrow}</Eyebrow>
        <Text variant="bodyStrong" style={styles.title}>
          {title}
        </Text>
        {lines.map((line) =>
          line.icon ? (
            <IconText
              key={line.text}
              icon={line.icon}
              iconColor={colors.textMuted}
              color={line.muted ? colors.textMuted : colors.textSecondary}
              gap={6}
            >
              {line.text}
            </IconText>
          ) : (
            <Text key={line.text} variant="small" color={line.muted ? colors.textMuted : colors.textSecondary}>
              {line.text}
            </Text>
          ),
        )}
        {onDirections ? (
          <Button
            label="Directions"
            icon="directions"
            variant="secondary"
            size="small"
            onPress={onDirections}
            accessibilityHint={directionsLabel}
            style={styles.directions}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stop: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    gap: 2,
  },
  title: {
    marginTop: 2,
  },
  directions: {
    marginTop: spacing.sm,
  },
});
