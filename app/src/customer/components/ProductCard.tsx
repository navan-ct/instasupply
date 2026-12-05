import { Pressable, StyleSheet, View } from 'react-native';

import { ProductImage, QuantityStepper, Text } from '@/components';
import { formatMoney } from '@/lib/format';
import { MAX_UNITS_PER_PRODUCT } from '@/lib/pricing';
import { colors, radius, spacing } from '@/theme';
import { useCart } from '../CartProvider';
import { productImageUrl } from '../CatalogProvider';
import type { Product } from '../types';

type ProductCardProps = {
  product: Product;
  onOpen: () => void;
};

/** A product in the shop grid (UX.md C1). Tapping outside the add control opens the details. */
export function ProductCard({ product, onOpen }: ProductCardProps) {
  const cart = useCart();
  const quantity = cart.quantityOf(product.id);
  const atProductLimit = quantity >= MAX_UNITS_PER_PRODUCT;
  const available = product.is_available;

  return (
    <View style={styles.card}>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`${product.name}, ${formatMoney(product.price_cents)}${available ? '' : ', out of stock'}${quantity ? `, ${quantity} in cart` : ''}`}
        accessibilityHint="Opens product details"
        style={({ pressed }) => [styles.pressable, pressed && styles.pressed]}
      >
        <View>
          <ProductImage uri={productImageUrl(product.image_path)} style={styles.image} dimmed={!available} />
          {!available ? (
            <View style={styles.unavailable}>
              <Text variant="caption" color={colors.onInk} style={styles.unavailableText}>
                Out of stock
              </Text>
            </View>
          ) : null}
          {quantity > 0 ? (
            <View style={styles.inCart} importantForAccessibility="no">
              <Text variant="caption" color={colors.onInk} style={styles.inCartText}>
                {quantity}
              </Text>
            </View>
          ) : null}
        </View>
        <View style={styles.body}>
          <Text variant="smallStrong" numberOfLines={2} color={available ? colors.text : colors.textMuted}>
            {product.name}
          </Text>
          <Text variant="caption" color={colors.textMuted} numberOfLines={2}>
            {product.description}
          </Text>
          <Text variant="bodyStrong" style={styles.price} color={available ? colors.text : colors.textMuted}>
            {formatMoney(product.price_cents)}
          </Text>
        </View>
      </Pressable>

      {available ? (
        <View style={styles.control}>
          {quantity === 0 ? (
            <Pressable
              onPress={() => cart.add(product.id)}
              disabled={!cart.canAdd(product.id)}
              accessibilityRole="button"
              accessibilityLabel={`Add ${product.name}`}
              accessibilityState={{ disabled: !cart.canAdd(product.id) }}
              style={({ pressed }) => [
                styles.add,
                !cart.canAdd(product.id) && styles.addDisabled,
                pressed && styles.addPressed,
              ]}
            >
              <Text variant="smallStrong" color={cart.canAdd(product.id) ? colors.onInk : colors.placeholder}>
                Add
              </Text>
            </Pressable>
          ) : (
            <QuantityStepper
              value={quantity}
              itemName={product.name}
              size="sm"
              stretch
              removeAtOne
              canDecrement
              canIncrement={cart.canAdd(product.id)}
              onIncrement={() => cart.add(product.id)}
              onDecrement={() => cart.decrement(product.id)}
            />
          )}
          {atProductLimit ? (
            <Text variant="caption" color={colors.textMuted} style={styles.limit}>
              You can add up to 10.
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
  },
  pressable: {
    borderRadius: radius.md,
  },
  pressed: {
    opacity: 0.75,
  },
  image: {
    aspectRatio: 1,
    borderRadius: radius.md,
  },
  unavailable: {
    position: 'absolute',
    left: spacing.xs,
    top: spacing.xs,
    backgroundColor: 'rgba(10,10,10,0.78)',
    paddingHorizontal: spacing.xs,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  unavailableText: {
    fontWeight: '600',
  },
  inCart: {
    position: 'absolute',
    right: spacing.xs,
    top: spacing.xs,
    minWidth: 26,
    height: 26,
    paddingHorizontal: 7,
    borderRadius: 13,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inCartText: {
    fontWeight: '700',
  },
  body: {
    paddingTop: spacing.sm,
    gap: 3,
  },
  price: {
    marginTop: 4,
  },
  control: {
    marginTop: spacing.sm,
    gap: 6,
  },
  add: {
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addDisabled: {
    backgroundColor: colors.surfacePressed,
  },
  addPressed: {
    backgroundColor: '#2A2A2A',
  },
  limit: {
    textAlign: 'center',
  },
});
