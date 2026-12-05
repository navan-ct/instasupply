import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, RefreshControl, SectionList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Eyebrow, Icon, OfflineNotice, Skeleton, Spinner, StateView, StatusBadge, Text } from '@/components';
import { useOrders } from '@/customer/OrdersProvider';
import { STATUS_LABEL, STATUS_TONE, customerStatus, isActive, refundShort } from '@/customer/status';
import type { Order } from '@/customer/types';
import { formatItemCount, formatMoney, formatTime, orderNumber } from '@/lib/format';
import { colors, layout, radius, spacing } from '@/theme';

/** C7. Orders: all the customer's orders, active first (UX.md C7). */
export default function OrdersScreen() {
  const orders = useOrders();

  const sections = useMemo(() => {
    const active: Order[] = [];
    const past: Order[] = [];
    for (const order of orders.orders) {
      (isActive(customerStatus(order, !!orders.paidOnDevice[order.id])) ? active : past).push(order);
    }
    // A group with no orders is not shown.
    return [
      ...(active.length ? [{ title: 'Active', data: active }] : []),
      ...(past.length ? [{ title: 'Past', data: past }] : []),
    ];
  }, [orders.orders, orders.paidOnDevice]);

  const header = (
    <View style={styles.heading}>
      <Eyebrow>Your orders</Eyebrow>
      <Text variant="display" accessibilityRole="header">
        Orders
      </Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <OfflineNotice reconnecting={orders.live === 'reconnecting'} />
      <SectionList
        sections={orders.state === 'ready' ? sections : []}
        keyExtractor={(order) => order.id}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        stickySectionHeadersEnabled={false}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={header}
        renderSectionHeader={({ section }) => (
          <Text variant="label" color={colors.textSecondary} style={styles.sectionHeader} accessibilityRole="header">
            {section.title}
          </Text>
        )}
        renderItem={({ item, index, section }) => (
          <OrderRow
            order={item}
            paidOnDevice={!!orders.paidOnDevice[item.id]}
            first={index === 0}
            last={index === section.data.length - 1}
          />
        )}
        ListEmptyComponent={
          orders.state === 'loading' ? (
            <View style={styles.skeleton} accessible accessibilityLabel="Loading orders">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} height={84} radius={radius.lg} />
              ))}
            </View>
          ) : orders.state === 'error' ? (
            <StateView
              icon="alert"
              tone="error"
              title="We couldn't load your orders"
              message="Check your connection and try again."
              action={{ label: 'Try again', onPress: () => void orders.refresh() }}
            />
          ) : (
            <StateView
              icon="bag"
              title="No orders yet"
              message="Your orders will appear here."
              action={{ label: 'Start shopping', onPress: () => router.navigate('/customer') }}
            />
          )
        }
        ListFooterComponent={
          orders.loadingMore ? (
            <View style={styles.footer}>
              <Spinner accessibilityLabel="Loading more orders" />
            </View>
          ) : undefined
        }
        onEndReachedThreshold={0.4}
        onEndReached={() => void orders.loadMore()}
        refreshControl={
          orders.state === 'ready' ? (
            <RefreshControl
              refreshing={orders.refreshing}
              onRefresh={() => void orders.refresh()}
              tintColor={colors.textMuted}
              colors={[colors.ink]}
            />
          ) : undefined
        }
      />
    </SafeAreaView>
  );
}

function OrderRow({ order, paidOnDevice, first, last }: { order: Order; paidOnDevice: boolean; first: boolean; last: boolean }) {
  const status = customerStatus(order, paidOnDevice);
  const ended = status === 'cancelled' || status === 'expired';
  const label = ended ? `${STATUS_LABEL[status]} · ${refundShort(order)}` : STATUS_LABEL[status];
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/customer/order/[id]', params: { id: order.id } })}
      accessibilityRole="button"
      accessibilityLabel={`Order ${orderNumber(order.id)}, ${label}, placed ${formatTime(order.created_at)}, ${formatItemCount(order.item_count)}, ${formatMoney(order.total_cents)}`}
      style={({ pressed }) => [
        styles.row,
        first && styles.rowFirst,
        last && styles.rowLast,
        !first && styles.rowJoined,
        pressed && styles.rowPressed,
      ]}
    >
      <View style={styles.rowBody}>
        <View style={styles.rowTop}>
          <Text variant="bodyStrong">{orderNumber(order.id)}</Text>
          <Text variant="bodyStrong" style={styles.amount}>
            {formatMoney(order.total_cents)}
          </Text>
        </View>
        <Text variant="small" color={colors.textSecondary}>
          {formatTime(order.created_at)} · {formatItemCount(order.item_count)}
        </Text>
        <View style={styles.badge}>
          <StatusBadge label={label} tone={STATUS_TONE[status]} />
        </View>
      </View>
      <Icon name="chevronRight" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingHorizontal: layout.gutter,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
    flexGrow: 1,
  },
  heading: {
    gap: spacing.xs,
    paddingTop: spacing.xs,
    marginBottom: spacing.sm,
  },
  sectionHeader: {
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  skeleton: {
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  footer: {
    paddingVertical: spacing.lg,
    alignItems: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md - 2,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  rowFirst: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  rowLast: {
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
  },
  rowJoined: {
    borderTopWidth: 0,
  },
  rowPressed: {
    backgroundColor: colors.surface,
  },
  rowBody: {
    flex: 1,
    gap: 3,
  },
  rowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  amount: {
    fontVariant: ['tabular-nums'],
  },
  badge: {
    marginTop: 4,
  },
});
