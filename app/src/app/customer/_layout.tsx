import { StripeProvider } from '@stripe/stripe-react-native';
import { Stack } from 'expo-router';

import { CartProvider } from '@/customer/CartProvider';
import { CatalogProvider } from '@/customer/CatalogProvider';
import { OrdersProvider } from '@/customer/OrdersProvider';
import { colors } from '@/theme';
import { stackHeaderOptions } from '@/theme/navigation';

const publishableKey = process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? '';

/**
 * Customer screens (UX.md Section 6). The main sections are tabs; the product sheet, cart,
 * drop-off point and order screens open on top of them.
 */
export default function CustomerLayout() {
  return (
    <StripeProvider publishableKey={publishableKey} urlScheme="instasupply">
      <CatalogProvider>
        <CartProvider>
          <OrdersProvider>
            <Stack screenOptions={{ ...stackHeaderOptions, contentStyle: { backgroundColor: colors.background } }}>
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen
                name="product/[id]"
                options={{
                  headerShown: false,
                  presentation: 'formSheet',
                  sheetAllowedDetents: 'fitToContents',
                  sheetGrabberVisible: true,
                  sheetCornerRadius: 28,
                }}
              />
              <Stack.Screen name="cart" options={{ title: 'Cart' }} />
              <Stack.Screen name="drop-off" options={{ title: 'Drop-off point' }} />
              <Stack.Screen name="order/[id]" options={{ title: 'Order' }} />
            </Stack>
          </OrdersProvider>
        </CartProvider>
      </CatalogProvider>
    </StripeProvider>
  );
}
