import { useNativeState } from '@expo/ui';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, View } from 'react-native';

import {
  AmountRow,
  Banner,
  Button,
  Card,
  Divider,
  Icon,
  MapPreview,
  OfflineNotice,
  ProductImage,
  QuantityStepper,
  Screen,
  SectionTitle,
  StateView,
  Text,
  TextField,
  useIsOffline,
  useToast,
} from '@/components';
import { useCart } from '@/customer/CartProvider';
import { productImageUrl, useCatalog } from '@/customer/CatalogProvider';
import { useOrders } from '@/customer/OrdersProvider';
import { pendingPayments } from '@/customer/pendingPayment';
import { COMMON_MESSAGES, type CommonFailure } from '@/lib/errors';
import { formatKm, formatMoney } from '@/lib/format';
import { callFunction } from '@/lib/functions';
import { MAX_NOTE_LENGTH, deliveryFeeCents, distanceKm, isInRange } from '@/lib/pricing';
import { colors, radius, spacing } from '@/theme';

type CreateOrderResponse = {
  order: { id: string; total_cents: number };
  client_secret: string | null;
};

type PlaceError = { message: string; viewOrders?: boolean };

const NOTE_COUNTER_FROM = 160;

/** C3. Cart: review items, set the drop-off point and note, and continue to payment (UX.md C3). */
export default function CartScreen() {
  const cart = useCart();
  const catalog = useCatalog();
  const orders = useOrders();
  const toast = useToast();
  const offline = useIsOffline();

  const noteState = useNativeState(cart.note);
  const [placing, setPlacing] = useState(false);
  // An error is shown only while the cart and drop-off point are as they were when it happened.
  const cartKey = JSON.stringify([cart.items, cart.dropoff?.latitude, cart.dropoff?.longitude]);
  const [errorState, setErrorState] = useState<(PlaceError & { key: string }) | null>(null);
  const error = errorState?.key === cartKey ? errorState : null;
  const setError = (next: PlaceError | null) => setErrorState(next ? { ...next, key: cartKey } : null);
  /** Products the server reported as unavailable, until the catalogue catches up. */
  const [refusedIds, setRefusedIds] = useState<string[]>([]);

  // Freshness: current prices and availability every time the cart opens.
  useEffect(() => {
    void catalog.refresh({ silent: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const lines = useMemo(
    () =>
      Object.entries(cart.items).map(([productId, quantity]) => {
        const product = catalog.productById.get(productId) ?? null;
        const available = !!product?.is_available && !refusedIds.includes(productId);
        return { productId, quantity, product, available };
      }),
    [cart.items, catalog.productById, refusedIds],
  );

  const store = catalog.store;
  const subtotal = lines.reduce((sum, l) => sum + (l.product?.price_cents ?? 0) * l.quantity, 0);
  const km = store && cart.dropoff ? distanceKm(store, cart.dropoff) : null;
  const inRange = store && km !== null ? isInRange(store, km) : false;
  const fee = store && km !== null && inRange ? deliveryFeeCents(store, km) : null;
  const total = fee !== null ? subtotal + fee : null;
  const hasUnavailable = lines.some((l) => !l.available);
  const maxKm = store ? Number(store.max_distance_km) : 15;

  const blockedReason = hasUnavailable
    ? 'Remove out-of-stock items to continue.'
    : !cart.dropoff
      ? 'Set a drop-off point to continue.'
      : !inRange
        ? `Choose a drop-off point within ${maxKm} km.`
        : offline
          ? "You're offline. Connect to the internet to continue."
          : null;

  const removeLine = (productId: string, quantity: number, name: string) => {
    cart.remove(productId);
    setRefusedIds((ids) => ids.filter((id) => id !== productId));
    toast.show({
      message: `Removed ${name}`,
      action: { label: 'Undo', onPress: () => cart.setQuantity(productId, quantity) },
    });
  };

  const placeOrder = async () => {
    if (placing || blockedReason || !cart.dropoff || total === null) return;
    Keyboard.dismiss();
    const note = noteState.get().trim();
    cart.setNote(note);
    setError(null);
    setPlacing(true);
    const orderId = cart.orderIdForAttempt();
    const result = await callFunction<CreateOrderResponse>('create-order', {
      order_id: orderId,
      items: lines.map((l) => ({ product_id: l.productId, quantity: l.quantity })),
      dropoff: { latitude: cart.dropoff.latitude, longitude: cart.dropoff.longitude },
      note,
    });

    if (result.ok) {
      pendingPayments.set(orderId, {
        clientSecret: result.data.client_secret,
        totalCents: result.data.order.total_cents,
        shownTotalCents: total,
      });
      await orders.fetchOrder(orderId);
      cart.completeOrder();
      // The cart and drop-off screens leave the history; back from the order returns to the shop.
      router.replace({ pathname: '/customer/order/[id]', params: { id: orderId } });
      return;
    }

    setPlacing(false);
    switch (result.code) {
      case 'product_unavailable': {
        const ids = (result.details.product_ids as string[] | undefined) ?? [];
        setRefusedIds(ids);
        void catalog.refresh({ silent: true });
        const names = ids.map((id) => catalog.productById.get(id)?.name).filter(Boolean);
        setError({
          message:
            names.length === 1
              ? `${names[0]} is now out of stock. Remove it to continue.`
              : 'Some items are now out of stock. Remove them to continue.',
        });
        break;
      }
      case 'quantity_limit':
        setError({ message: 'You can add up to 10 of each item and 20 items per order.' });
        break;
      case 'out_of_range':
        setError({ message: `This drop-off point is more than ${maxKm} km from the store. Choose a closer point.` });
        break;
      case 'note_too_long':
        setError({ message: `Your note can be up to ${MAX_NOTE_LENGTH} characters.` });
        break;
      case 'too_many_unpaid':
        setError({
          message: 'You have 3 orders waiting for payment. Pay for or cancel one to place a new order.',
          viewOrders: true,
        });
        break;
      case 'payment_unavailable':
        setError({ message: "We couldn't start your payment. You haven't been charged. Please try again." });
        break;
      case 'offline':
      case 'timeout':
      case 'server':
        setError({ message: COMMON_MESSAGES[result.code as CommonFailure] });
        break;
      default:
        setError({ message: COMMON_MESSAGES.server });
    }
  };

  if (cart.unitCount === 0 && !placing) {
    return (
      <Screen edges={['left', 'right', 'bottom']} header={<OfflineNotice />} centered>
        <StateView
          icon="bag"
          title="Your cart is empty"
          message="Add a few items from the shop to get started."
          action={{ label: 'Browse products', onPress: () => router.back() }}
        />
      </Screen>
    );
  }

  return (
    <Screen
      edges={['left', 'right', 'bottom']}
      header={<OfflineNotice />}
      footer={
        <View style={styles.footer}>
          {error ? (
            <Banner tone="error" message={error.message}>
              {error.viewOrders ? (
                <Button label="View orders" variant="text" onPress={() => router.navigate('/customer/orders')} />
              ) : null}
            </Banner>
          ) : null}
          {blockedReason && !error ? (
            <Text variant="caption" color={colors.textSecondary} align="center">
              {blockedReason}
            </Text>
          ) : null}
          <Button
            label="Continue to payment"
            loadingLabel="Placing order…"
            loading={placing}
            disabled={!!blockedReason || total === null || catalog.state !== 'ready'}
            onPress={() => void placeOrder()}
            accessibilityHint={blockedReason ?? undefined}
          />
        </View>
      }
    >
      <SectionTitle>{`Items (${cart.unitCount})`}</SectionTitle>
      <Card padded={false}>
        {lines.map((line, index) => (
          <View key={line.productId}>
            {index > 0 ? <Divider inset={spacing.md} /> : null}
            <CartLine
              name={line.product?.name ?? 'Product'}
              imagePath={line.product?.image_path ?? null}
              unitPrice={line.product?.price_cents ?? 0}
              quantity={line.quantity}
              available={line.available}
              canIncrement={cart.canAdd(line.productId)}
              disabled={placing}
              onIncrement={() => cart.add(line.productId)}
              onDecrement={() =>
                line.quantity === 1
                  ? removeLine(line.productId, 1, line.product?.name ?? 'item')
                  : cart.decrement(line.productId)
              }
              onRemove={() => removeLine(line.productId, line.quantity, line.product?.name ?? 'item')}
            />
          </View>
        ))}
      </Card>
      {cart.unitCount >= 20 ? (
        <Text variant="caption" color={colors.textMuted} style={styles.hint}>
          An order can have up to 20 items.
        </Text>
      ) : null}

      <View style={styles.section}>
        <SectionTitle>Drop-off</SectionTitle>
        {cart.dropoff && store ? (
          <Card>
            <MapPreview dropoff={cart.dropoff} store={store} />
            <View style={styles.dropoffRow}>
              <View style={styles.dropoffText}>
                <Text variant="bodyStrong">{cart.dropoff.source === 'current' ? 'Current location' : 'Set on map'}</Text>
                <Text variant="small" color={inRange ? colors.textSecondary : colors.danger}>
                  {km !== null ? `${formatKm(km)} from the store` : ''}
                </Text>
              </View>
              <Button
                label="Change"
                variant="text"
                disabled={placing}
                onPress={() => router.push('/customer/drop-off')}
                style={styles.change}
              />
            </View>
            {!inRange && km !== null ? (
              <Banner
                tone="error"
                message={`This point is ${formatKm(km)} from the store. We deliver within ${maxKm} km.`}
                style={styles.rangeBanner}
              />
            ) : null}
          </Card>
        ) : (
          <Pressable
            onPress={() => router.push('/customer/drop-off')}
            disabled={placing}
            accessibilityRole="button"
            accessibilityLabel="Set drop-off point"
            style={({ pressed }) => [styles.setDropoff, pressed && styles.setDropoffPressed]}
          >
            <View style={styles.setDropoffIcon}>
              <Icon name="pin" size={20} />
            </View>
            <View style={styles.dropoffText}>
              <Text variant="bodyStrong">Set drop-off point</Text>
              <Text variant="small" color={colors.textSecondary}>
                Choose where the driver should deliver.
              </Text>
            </View>
            <Icon name="chevronRight" size={18} color={colors.textMuted} />
          </Pressable>
        )}
      </View>

      <View style={styles.section}>
        <TextField
          label="Note for the driver (optional)"
          value={noteState}
          onChangeText={(text) => {
            if (error?.message.startsWith('Your note')) setError(null);
            if (text.length <= MAX_NOTE_LENGTH + 50) cart.setNote(text);
          }}
          placeholder="For example, a site entrance or gate code"
          multiline
          numberOfLines={3}
          maxLength={MAX_NOTE_LENGTH}
          disabled={placing}
          footer={
            cart.note.length >= NOTE_COUNTER_FROM ? (
              <Text
                variant="caption"
                color={cart.note.length >= MAX_NOTE_LENGTH ? colors.danger : colors.textMuted}
                align="right"
                accessibilityLabel={`${cart.note.length} of ${MAX_NOTE_LENGTH} characters`}
              >
                {cart.note.length}/{MAX_NOTE_LENGTH}
              </Text>
            ) : null
          }
        />
      </View>

      <View style={styles.section}>
        <SectionTitle>Summary</SectionTitle>
        <Card style={styles.summary}>
          <AmountRow label="Items subtotal" value={formatMoney(subtotal)} />
          <AmountRow
            label="Delivery fee"
            value={fee !== null ? formatMoney(fee) : '—'}
            detail={fee === null ? 'Added once you set a drop-off point' : undefined}
          />
          <Divider />
          <AmountRow label="Total" value={total !== null ? formatMoney(total) : '—'} strong />
        </Card>
      </View>
    </Screen>
  );
}

type CartLineProps = {
  name: string;
  imagePath: string | null;
  unitPrice: number;
  quantity: number;
  available: boolean;
  canIncrement: boolean;
  disabled: boolean;
  onIncrement: () => void;
  onDecrement: () => void;
  onRemove: () => void;
};

function CartLine(props: CartLineProps) {
  const { name, imagePath, unitPrice, quantity, available, canIncrement, disabled } = props;
  return (
    <View style={styles.line}>
      <ProductImage uri={productImageUrl(imagePath)} style={styles.lineImage} dimmed={!available} />
      <View style={styles.lineBody}>
        <View style={styles.lineTop}>
          <View style={styles.lineName}>
            <Text variant="bodyStrong" numberOfLines={2} color={available ? colors.text : colors.textMuted}>
              {name}
            </Text>
            <Text variant="caption" color={colors.textMuted}>
              {formatMoney(unitPrice)} each
            </Text>
          </View>
          <Text variant="bodyStrong" style={styles.lineTotal} color={available ? colors.text : colors.textMuted}>
            {formatMoney(unitPrice * quantity)}
          </Text>
        </View>
        {available ? (
          <View style={styles.lineControls}>
            <QuantityStepper
              value={quantity}
              itemName={name}
              size="sm"
              canIncrement={canIncrement}
              canDecrement
              removeAtOne
              disabled={disabled}
              onIncrement={props.onIncrement}
              onDecrement={props.onDecrement}
            />
            <Button label="Remove" variant="text" disabled={disabled} onPress={props.onRemove} style={styles.removeButton} />
          </View>
        ) : (
          <View style={styles.unavailableRow}>
            <Text variant="caption" color={colors.danger} style={styles.unavailableText}>
              Out of stock
            </Text>
            <Button label="Remove" variant="text" disabled={disabled} onPress={props.onRemove} style={styles.removeButton} />
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: spacing.xl,
  },
  hint: {
    marginTop: spacing.xs,
    paddingHorizontal: spacing.xxs,
  },
  line: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
  },
  lineImage: {
    width: 64,
    height: 64,
    borderRadius: radius.sm,
  },
  lineBody: {
    flex: 1,
    gap: spacing.xs,
  },
  lineTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  lineName: {
    flex: 1,
    gap: 2,
  },
  lineTotal: {
    fontVariant: ['tabular-nums'],
  },
  lineControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  removeButton: {
    alignSelf: 'auto',
    marginRight: -spacing.sm,
  },
  unavailableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  unavailableText: {
    flex: 1,
  },
  dropoffRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  dropoffText: {
    flex: 1,
    gap: 2,
  },
  change: {
    alignSelf: 'auto',
    marginRight: -spacing.sm,
  },
  rangeBanner: {
    marginTop: spacing.sm,
  },
  setDropoff: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
  },
  setDropoffPressed: {
    backgroundColor: colors.surface,
  },
  setDropoffIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summary: {
    gap: spacing.sm,
  },
  footer: {
    gap: spacing.sm,
  },
});
