import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Eyebrow, Icon, OfflineNotice, Screen, Skeleton, StateView, Text, Wordmark } from '@/components';
import { useCart } from '@/customer/CartProvider';
import { useCatalog } from '@/customer/CatalogProvider';
import { ActiveOrderNotice } from '@/customer/components/ActiveOrderNotice';
import { ProductCard } from '@/customer/components/ProductCard';
import { useOrders } from '@/customer/OrdersProvider';
import { customerStatus, isActive } from '@/customer/status';
import type { Product } from '@/customer/types';
import { formatItemCount, formatMoney } from '@/lib/format';
import { MAX_UNITS_PER_ORDER } from '@/lib/pricing';
import { colors, radius, spacing } from '@/theme';

/** C1. Shop: browse products and add them to the cart (UX.md Section 6, C1). */
export default function ShopScreen() {
  const catalog = useCatalog();
  const cart = useCart();
  const orders = useOrders();

  const activeOrders = useMemo(
    () => orders.orders.filter((o) => isActive(customerStatus(o, !!orders.paidOnDevice[o.id]))),
    [orders.orders, orders.paidOnDevice],
  );

  const subtotal = useMemo(
    () =>
      Object.entries(cart.items).reduce(
        (sum, [id, quantity]) => sum + (catalog.productById.get(id)?.price_cents ?? 0) * quantity,
        0,
      ),
    [cart.items, catalog.productById],
  );

  const refresh = () => {
    void catalog.refresh();
    void orders.refresh({ silent: true });
  };

  return (
    <Screen
      header={<OfflineNotice reconnecting={orders.live === 'reconnecting'} />}
      refreshing={catalog.refreshing}
      onRefresh={catalog.state === 'ready' ? refresh : undefined}
      footer={cart.unitCount > 0 && catalog.state === 'ready' ? <CartSummary units={cart.unitCount} subtotal={subtotal} /> : undefined}
    >
      <View style={styles.brand}>
        <Wordmark />
      </View>

      <View style={styles.heading}>
        <Eyebrow>Jobsite supplies</Eyebrow>
        <Text variant="display" accessibilityRole="header">
          Shop
        </Text>
        {catalog.store ? (
          <View style={styles.storeLine}>
            <Icon name="pin" size={16} color={colors.textSecondary} />
            <Text variant="small" color={colors.textSecondary} style={styles.storeText}>
              Delivery within {Number(catalog.store.max_distance_km)}{'\u00A0'}km of {catalog.store.name}
            </Text>
          </View>
        ) : null}
      </View>

      {activeOrders.length > 0 ? (
        <View style={styles.notice}>
          <ActiveOrderNotice
            orders={activeOrders}
            paidOnDevice={orders.paidOnDevice}
            onOpenOrder={(id) => router.push({ pathname: '/customer/order/[id]', params: { id } })}
            onOpenOrders={() => router.navigate('/customer/orders')}
          />
        </View>
      ) : null}

      {catalog.state === 'loading' ? <ProductGridSkeleton /> : null}

      {catalog.state === 'error' ? (
        <StateView
          icon="alert"
          tone="error"
          title="We couldn't load products"
          message="Check your connection and try again."
          action={{ label: 'Try again', onPress: () => void catalog.refresh() }}
        />
      ) : null}

      {catalog.state === 'ready' && catalog.products.length === 0 ? (
        <StateView
          icon="store"
          title="Nothing available right now"
          message="Please check back soon."
        />
      ) : null}

      {catalog.state === 'ready' && catalog.products.length > 0 ? (
        <ProductGrid
          products={catalog.products}
          onOpen={(product) => router.push({ pathname: '/customer/product/[id]', params: { id: product.id } })}
        />
      ) : null}
    </Screen>
  );
}

function ProductGrid({ products, onOpen }: { products: Product[]; onOpen: (product: Product) => void }) {
  const rows: Product[][] = [];
  for (let i = 0; i < products.length; i += 2) rows.push(products.slice(i, i + 2));
  return (
    <View style={styles.grid}>
      {rows.map((row) => (
        <View key={row[0].id} style={styles.row}>
          {row.map((product) => (
            <ProductCard key={product.id} product={product} onOpen={() => onOpen(product)} />
          ))}
          {row.length === 1 ? <View style={styles.spacer} /> : null}
        </View>
      ))}
    </View>
  );
}

function ProductGridSkeleton() {
  return (
    <View style={styles.grid} accessibilityLabel="Loading products" accessible>
      {[0, 1].map((row) => (
        <View key={row} style={styles.row}>
          {[0, 1].map((col) => (
            <View key={col} style={styles.spacer}>
              <Skeleton height={0} style={styles.skeletonImage} radius={radius.md} />
              <Skeleton height={14} width="80%" style={styles.skeletonLine} />
              <Skeleton height={12} width="95%" style={styles.skeletonLineSmall} />
              <Skeleton height={16} width="35%" style={styles.skeletonLine} />
              <Skeleton height={36} radius={radius.pill} style={styles.skeletonLine} />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/** "View cart · 3 items · $14.97", the items subtotal before the delivery fee. */
function CartSummary({ units, subtotal }: { units: number; subtotal: number }) {
  const full = units >= MAX_UNITS_PER_ORDER;
  return (
    <View style={styles.summaryWrap}>
      {full ? (
        <Text variant="caption" color={colors.textSecondary} align="center">
          You can order up to 20 items at a time.
        </Text>
      ) : null}
      <Pressable
        onPress={() => router.push('/customer/cart')}
        accessibilityRole="button"
        accessibilityLabel={`View cart, ${formatItemCount(units)}, ${formatMoney(subtotal)}`}
        style={({ pressed }) => [styles.summary, pressed && styles.summaryPressed]}
      >
        <View style={styles.summaryLeft}>
          <View style={styles.summaryCount}>
            <Icon name="bag" size={18} color={colors.ink} />
          </View>
          <Text variant="button" color={colors.onInk}>
            View cart · {formatItemCount(units)}
          </Text>
        </View>
        <Text variant="button" color={colors.onInk} style={styles.summaryAmount}>
          {formatMoney(subtotal)}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  brand: {
    paddingTop: spacing.xs,
    paddingBottom: spacing.xl,
  },
  heading: {
    gap: spacing.xs,
  },
  storeLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  storeText: {
    flexShrink: 1,
  },
  notice: {
    marginTop: spacing.lg,
  },
  grid: {
    marginTop: spacing.lg,
    gap: spacing.xl,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  spacer: {
    flex: 1,
  },
  skeletonImage: {
    aspectRatio: 1,
    height: undefined,
  },
  skeletonLine: {
    marginTop: spacing.sm,
  },
  skeletonLineSmall: {
    marginTop: 6,
  },
  summaryWrap: {
    gap: spacing.xs,
  },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
    paddingLeft: spacing.sm,
    paddingRight: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
  },
  summaryPressed: {
    backgroundColor: '#2A2A2A',
  },
  summaryLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  summaryCount: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.onInk,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryAmount: {
    fontVariant: ['tabular-nums'],
  },
});
