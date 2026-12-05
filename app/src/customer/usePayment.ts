import { PaymentSheet, PaymentSheetError, useStripe } from '@stripe/stripe-react-native';
import { useCallback, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { callFunction } from '@/lib/functions';
import { colors, radius } from '@/theme';
import { useOrders } from './OrdersProvider';

/** What happened when the customer tried to pay (UX.md C5, Results). */
export type PaymentOutcome =
  | { kind: 'completed' }
  | { kind: 'closed' }
  | { kind: 'failed' }
  /** The payment had already gone through; the order was confirmed without opening the form. */
  | { kind: 'alreadyPaid' }
  /** The order can no longer be paid (for example, 30 minutes have passed). */
  | { kind: 'notPayable' }
  | { kind: 'unavailable' };

type SyncResponse = { order_status: string; payment_status: string; client_secret: string | null };

const APPEARANCE = {
  font: Platform.OS === 'ios' ? { family: 'PlusJakartaSans-Regular' } : undefined,
  colors: {
    primary: colors.ink,
    background: colors.background,
    componentBackground: colors.background,
    componentBorder: colors.borderStrong,
    componentDivider: colors.border,
    primaryText: colors.text,
    secondaryText: colors.textSecondary,
    placeholderText: colors.placeholder,
    icon: colors.textSecondary,
    error: colors.danger,
  },
  shapes: { borderRadius: radius.md, borderWidth: 1 },
};

/**
 * Opens Stripe's PaymentSheet for an order. The result of PaymentSheet is never treated as proof
 * of payment: a completed payment only marks the order as "Confirming payment" until the server
 * confirms it (UX.md Section 2, principle 2).
 */
export function usePayment() {
  const { initPaymentSheet, presentPaymentSheet } = useStripe();
  const { markPaidOnDevice, fetchOrder } = useOrders();
  const [preparing, setPreparing] = useState(false);
  const busy = useRef(false);

  const present = useCallback(
    async (orderId: string, clientSecret: string): Promise<PaymentOutcome> => {
      const init = await initPaymentSheet({
        merchantDisplayName: 'InstaSupply',
        paymentIntentClientSecret: clientSecret,
        returnURL: 'instasupply://stripe-redirect',
        allowsDelayedPaymentMethods: false,
        // Cards only: no Link and no saved cards (PLAN.md Section 8, assumption 7).
        link: { display: PaymentSheet.LinkDisplay.NEVER },
        defaultBillingDetails: { address: { country: 'CA' } },
        style: 'alwaysLight',
        appearance: APPEARANCE,
      });
      if (init.error) return { kind: 'unavailable' };
      setPreparing(false);
      const { error } = await presentPaymentSheet();
      if (!error) {
        markPaidOnDevice(orderId);
        return { kind: 'completed' };
      }
      return error.code === PaymentSheetError.Canceled ? { kind: 'closed' } : { kind: 'failed' };
    },
    [initPaymentSheet, presentPaymentSheet, markPaidOnDevice],
  );

  /** Pays with a client secret just returned by create-order. */
  const payNewOrder = useCallback(
    async (orderId: string, clientSecret: string): Promise<PaymentOutcome> => {
      if (busy.current) return { kind: 'closed' };
      busy.current = true;
      setPreparing(true);
      try {
        return await present(orderId, clientSecret);
      } finally {
        busy.current = false;
        setPreparing(false);
      }
    },
    [present],
  );

  /** "Pay now": checks the payment with the server first, then opens the form if it can still be paid. */
  const payExistingOrder = useCallback(
    async (orderId: string): Promise<PaymentOutcome> => {
      if (busy.current) return { kind: 'closed' };
      busy.current = true;
      setPreparing(true);
      try {
        const sync = await callFunction<SyncResponse>('sync-payment', { order_id: orderId });
        if (!sync.ok) return { kind: 'unavailable' };
        if (sync.data.order_status !== 'pending_payment' || sync.data.payment_status === 'succeeded') {
          await fetchOrder(orderId);
          return { kind: 'alreadyPaid' };
        }
        if (!sync.data.client_secret) {
          await fetchOrder(orderId);
          return { kind: 'notPayable' };
        }
        return await present(orderId, sync.data.client_secret);
      } finally {
        busy.current = false;
        setPreparing(false);
      }
    },
    [present, fetchOrder],
  );

  return { preparing, payNewOrder, payExistingOrder };
}
