import { StyleSheet, View } from 'react-native';

import { colors, spacing } from '@/theme';
import { Text } from './Text';

export type TimelineStep = {
  label: string;
  /** The time it happened, already formatted. Empty while the step is still to come. */
  time: string | null;
  /** A step that ended the sequence early, such as a cancellation. */
  tone?: 'default' | 'danger';
};

/** A vertical list of steps with the time each one happened. Steps still to come are greyed out. */
export function Timeline({ steps }: { steps: TimelineStep[] }) {
  return (
    <View>
      {steps.map((step, index) => {
        const done = step.time !== null;
        const last = index === steps.length - 1;
        const dotColor = !done ? colors.borderStrong : step.tone === 'danger' ? colors.danger : colors.ink;
        return (
          <View
            key={step.label}
            style={styles.step}
            accessible
            accessibilityLabel={done ? `${step.label}, ${step.time}` : `${step.label}, not yet`}
          >
            <View style={styles.rail}>
              <View style={[styles.dot, { backgroundColor: done ? dotColor : colors.background, borderColor: dotColor }]} />
              {!last ? <View style={[styles.line, done && steps[index + 1].time !== null && styles.lineDone]} /> : null}
            </View>
            <View style={[styles.text, !last && styles.textSpaced]}>
              <Text variant="bodyStrong" color={done ? (step.tone === 'danger' ? colors.danger : colors.text) : colors.placeholder}>
                {step.label}
              </Text>
              <Text variant="small" color={done ? colors.textSecondary : colors.placeholder} style={styles.time}>
                {step.time ?? '—'}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const DOT = 12;

const styles = StyleSheet.create({
  step: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  rail: {
    width: DOT,
    alignItems: 'center',
    paddingTop: 6,
  },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    borderWidth: 2,
  },
  line: {
    flex: 1,
    width: 2,
    marginVertical: 3,
    borderRadius: 1,
    backgroundColor: colors.border,
  },
  lineDone: {
    backgroundColor: colors.ink,
  },
  text: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  textSpaced: {
    paddingBottom: spacing.md,
  },
  time: {
    fontVariant: ['tabular-nums'],
    paddingTop: 2,
  },
});
