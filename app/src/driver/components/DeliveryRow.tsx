import { useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { GroupedRow, Icon, StatusBadge, Text } from '@/components';
import { formatTime, orderNumber } from '@/lib/format';
import { colors, spacing } from '@/theme';
import { DELIVERY_LABEL, DELIVERY_TONE, deliverySummary, endedAt } from '../status';
import type { Delivery } from '../types';

type Props = {
  delivery: Delivery;
  first: boolean;
  last: boolean;
  highlighted: boolean;
  onPress: () => void;
};

/** A delivery in D1: order number, customer, status, items, distance, time and note (UX.md D1). */
export function DeliveryRow({ delivery, first, last, highlighted, onPress }: Props) {
  const [flash] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!highlighted) return;
    flash.setValue(1);
    Animated.timing(flash, { toValue: 0, duration: 2400, useNativeDriver: false }).start();
  }, [highlighted, flash]);

  const finished = delivery.status === 'delivered' || delivery.status === 'cancelled';
  const time = finished
    ? `${delivery.status === 'delivered' ? 'Delivered' : 'Cancelled'} ${formatTime(endedAt(delivery))}`
    : `Assigned ${formatTime(delivery.assigned_at ?? delivery.created_at)}`;
  const hasNote = delivery.dropoff_note.trim().length > 0;
  const label = DELIVERY_LABEL[delivery.status];

  return (
    <GroupedRow
      first={first}
      last={last}
      onPress={onPress}
      accessibilityLabel={`Order ${orderNumber(delivery.order_id)} for ${delivery.customer_first_name}, ${label}. ${deliverySummary(delivery)} from the store. ${time}.${hasNote ? ' Has a note.' : ''}`}
      style={styles.row}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          styles.flash,
          { opacity: flash },
        ]}
      />
      <View style={styles.top}>
        <Text variant="bodyStrong" style={styles.name} numberOfLines={1}>
          {delivery.customer_first_name}
        </Text>
        <StatusBadge label={label} tone={DELIVERY_TONE[delivery.status]} />
      </View>
      <Text variant="small" color={colors.textSecondary}>
        {orderNumber(delivery.order_id)} · {deliverySummary(delivery)}
      </Text>
      <View style={styles.bottom}>
        <Text variant="caption" color={colors.textMuted}>
          {time}
        </Text>
        {hasNote ? (
          <View style={styles.note}>
            <Icon name="note" size={14} color={colors.textMuted} />
            <Text variant="caption" color={colors.textMuted}>
              Note
            </Text>
          </View>
        ) : null}
      </View>
    </GroupedRow>
  );
}

/** The chevron's width in GroupedRow. */
const CHEVRON = 18;

const styles = StyleSheet.create({
  row: {
    overflow: 'hidden',
  },
  flash: {
    // The flash sits in the row's body; stretch it over the row's padding and chevron.
    left: -spacing.md,
    right: -(spacing.md + spacing.sm + CHEVRON),
    top: -(spacing.md - 2),
    bottom: -(spacing.md - 2),
    backgroundColor: '#FFF5D6',
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  name: {
    flexShrink: 1,
  },
  bottom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: 2,
  },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
});
