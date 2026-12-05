import { StyleSheet, View } from 'react-native';

import { Text } from '@/components';
import { colors, spacing } from '@/theme';
import type { CustomerStatus } from '../status';

const STEPS = ['Placed', 'Confirmed', 'Driver assigned', 'Picked up', 'Delivered'] as const;

const CURRENT: Partial<Record<CustomerStatus, number>> = {
  awaiting_payment: 0,
  confirming: 0,
  under_review: 0,
  finding_driver: 1,
  driver_assigned: 2,
  on_the_way: 3,
  delivered: 4,
};

/** The five steps of an order, with the current step marked (UX.md C6). Not used for cancelled or expired orders. */
export function OrderProgress({ status }: { status: CustomerStatus }) {
  const current = CURRENT[status] ?? 0;
  return (
    <View
      style={styles.container}
      accessible
      accessibilityLabel={`Progress: step ${current + 1} of ${STEPS.length}, ${STEPS[current]}`}
    >
      <View style={styles.track}>
        {STEPS.map((step, index) => (
          <View key={step} style={styles.segmentWrap}>
            <View style={[styles.segment, index <= current && styles.segmentDone]} />
          </View>
        ))}
      </View>
      <View style={styles.labels}>
        {STEPS.map((step, index) => (
          <Text
            key={step}
            variant="caption"
            color={index === current ? colors.text : index < current ? colors.textSecondary : colors.placeholder}
            style={[styles.label, index === current && styles.labelCurrent]}
            numberOfLines={2}
          >
            {step}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xs,
  },
  track: {
    flexDirection: 'row',
    gap: 4,
  },
  segmentWrap: {
    flex: 1,
  },
  segment: {
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
  },
  segmentDone: {
    backgroundColor: colors.ink,
  },
  labels: {
    flexDirection: 'row',
    gap: 4,
  },
  label: {
    flex: 1,
    fontSize: 11,
    lineHeight: 14,
  },
  labelCurrent: {
    fontWeight: '700',
  },
});
