import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native';

import { Icon, Text, type IconName } from '@/components';
import { orderNumber } from '@/lib/format';
import { colors, radius, spacing } from '@/theme';
import { customerStatus, type CustomerStatus } from '../status';
import type { Order } from '../types';

const HEADLINE: Record<CustomerStatus, string> = {
  awaiting_payment: 'Your order needs payment',
  confirming: "We're confirming your payment",
  under_review: 'Your payment is under review',
  finding_driver: "We're finding a driver for your order",
  driver_assigned: 'A driver is picking up your order',
  on_the_way: 'Your order is on the way',
  delivered: 'Your order was delivered',
  cancelled: 'Your order was cancelled',
  expired: 'Your order expired',
};

const ICON: Partial<Record<CustomerStatus, IconName>> = {
  awaiting_payment: 'card',
  confirming: 'clock',
  under_review: 'alert',
  on_the_way: 'truck',
};

type Props = {
  orders: Order[];
  paidOnDevice: Record<string, number>;
  onOpenOrder: (orderId: string) => void;
  onOpenOrders: () => void;
};

/**
 * The shop's notice for active orders (UX.md C1). One order opens its details; several open the
 * order list. It updates live, and changes are announced to screen readers.
 */
export function ActiveOrderNotice({ orders, paidOnDevice, onOpenOrder, onOpenOrders }: Props) {
  const single = orders.length === 1 ? orders[0] : null;
  const status = single ? customerStatus(single, !!paidOnDevice[single.id]) : null;
  const headline = single && status ? HEADLINE[status] : `${orders.length} active orders`;
  const detail = single ? `Order ${orderNumber(single.id)}` : 'View your orders';

  const previous = useRef(headline);
  useEffect(() => {
    if (previous.current !== headline) AccessibilityInfo.announceForAccessibility(headline);
    previous.current = headline;
  }, [headline]);

  if (orders.length === 0) return null;

  return (
    <Pressable
      onPress={() => (single ? onOpenOrder(single.id) : onOpenOrders())}
      accessibilityRole="button"
      accessibilityLabel={`${headline}. ${detail}`}
      accessibilityHint={single ? 'Opens the order' : 'Opens your orders'}
      style={({ pressed }) => [styles.notice, pressed && styles.pressed]}
    >
      <View style={styles.icon}>
        <Icon name={(status && ICON[status]) ?? 'bag'} size={20} color={colors.onInk} />
      </View>
      <View style={styles.text}>
        <Text variant="smallStrong" color={colors.onInk} numberOfLines={2}>
          {headline}
        </Text>
        <Text variant="caption" color="rgba(255,255,255,0.68)">
          {detail}
        </Text>
      </View>
      <Icon name="chevronRight" size={18} color={colors.onInk} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm + 2,
    paddingRight: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.ink,
  },
  pressed: {
    opacity: 0.88,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
    gap: 1,
  },
});
