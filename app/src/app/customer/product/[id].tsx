import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Icon, ProductImage, QuantityStepper, Text, useToast } from '@/components';
import { useCart } from '@/customer/CartProvider';
import { productImageUrl, useCatalog } from '@/customer/CatalogProvider';
import { formatMoney } from '@/lib/format';
import { MAX_UNITS_PER_ORDER, MAX_UNITS_PER_PRODUCT } from '@/lib/pricing';
import { colors, layout, radius, spacing } from '@/theme';

/** C2. Product details: the full details of one product, in a sheet over the shop (UX.md C2). */
export default function ProductDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { productById } = useCatalog();
  const cart = useCart();
  const toast = useToast();
  const insets = useSafeAreaInsets();

  const product = productById.get(id);
  const inCart = cart.quantityOf(id);
  const max = Math.max(1, cart.maxFor(id));
  const [quantity, setQuantity] = useState(() => Math.min(Math.max(inCart, 1), max));

  const close = () => (router.canGoBack() ? router.back() : router.replace('/customer'));

  if (!product) {
    return (
      <View style={[styles.container, { paddingBottom: insets.bottom + spacing.lg }]}>
        <Text variant="heading">{"This item isn't available."}</Text>
        <Button label="Back to shop" variant="secondary" onPress={close} style={styles.primary} />
      </View>
    );
  }

  const limitMessage =
    quantity >= MAX_UNITS_PER_PRODUCT
      ? 'You can add up to 10.'
      : quantity >= max
        ? `You can order up to ${MAX_UNITS_PER_ORDER} items at a time.`
        : null;

  const confirm = () => {
    cart.setQuantity(product.id, quantity);
    toast.show({ message: inCart ? 'Cart updated' : 'Added to cart' });
    close();
  };

  const remove = () => {
    cart.remove(product.id);
    toast.show({ message: 'Removed from cart' });
    close();
  };

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[styles.container, { paddingBottom: insets.bottom + spacing.lg }]}
      showsVerticalScrollIndicator={false}
    >
      <View>
        <ProductImage uri={productImageUrl(product.image_path)} style={styles.image} dimmed={!product.is_available} />
        <Pressable
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel="Close"
          hitSlop={8}
          style={({ pressed }) => [styles.close, pressed && styles.closePressed]}
        >
          <Icon name="close" size={18} />
        </Pressable>
      </View>

      <View style={styles.titleRow}>
        <Text variant="title" accessibilityRole="header" style={styles.name}>
          {product.name}
        </Text>
        <Text variant="title" style={styles.price}>
          {formatMoney(product.price_cents)}
        </Text>
      </View>
      <Text variant="body" color={colors.textSecondary} style={styles.description}>
        {product.description}
      </Text>

      {product.is_available ? (
        <>
          <View style={styles.quantityRow}>
            <Text variant="bodyStrong">Quantity</Text>
            <QuantityStepper
              value={quantity}
              itemName={product.name}
              canIncrement={quantity < max}
              canDecrement={quantity > 1}
              onIncrement={() => setQuantity((q) => Math.min(q + 1, max))}
              onDecrement={() => setQuantity((q) => Math.max(q - 1, 1))}
            />
          </View>
          {limitMessage ? (
            <Text variant="caption" color={colors.textMuted} align="right" style={styles.limit}>
              {limitMessage}
            </Text>
          ) : null}

          <Button
            label={inCart ? 'Update cart' : `Add to cart · ${formatMoney(product.price_cents * quantity)}`}
            onPress={confirm}
            style={styles.primary}
          />
          {inCart ? <Button label="Remove from cart" variant="text" onPress={remove} style={styles.remove} /> : null}
        </>
      ) : (
        <View style={styles.unavailable} accessibilityRole="text">
          <Icon name="info" size={18} color={colors.textSecondary} />
          <Text variant="small" color={colors.textSecondary} style={styles.unavailableText}>
            This item is out of stock.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    backgroundColor: colors.background,
  },
  container: {
    paddingHorizontal: layout.gutter,
    paddingTop: spacing.lg,
    width: '100%',
    maxWidth: layout.maxContentWidth + layout.gutter * 2,
    alignSelf: 'center',
  },
  image: {
    height: 240,
    borderRadius: radius.lg,
  },
  close: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  closePressed: {
    backgroundColor: colors.surface,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  name: {
    flex: 1,
  },
  price: {
    fontVariant: ['tabular-nums'],
  },
  description: {
    marginTop: spacing.xs,
  },
  quantityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.lg,
    paddingTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  limit: {
    marginTop: spacing.xs,
  },
  primary: {
    marginTop: spacing.lg,
  },
  remove: {
    marginTop: spacing.xs,
  },
  unavailable: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  unavailableText: {
    flex: 1,
  },
});
