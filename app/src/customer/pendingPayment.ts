/**
 * Hands the payment of a new order from the cart (C3) to the order screen (C6), which opens the
 * payment form on top of itself (UX.md C3, Actions). Kept in memory only.
 */
type PendingPayment = { clientSecret: string | null; totalCents: number; shownTotalCents: number };

const pending = new Map<string, PendingPayment>();

export const pendingPayments = {
  set(orderId: string, payment: PendingPayment) {
    pending.set(orderId, payment);
  },
  peek(orderId: string): PendingPayment | undefined {
    return pending.get(orderId);
  },
  /** Called once the order screen has taken the payment, so it is never opened twice. */
  forget(orderId: string) {
    pending.delete(orderId);
  },
};
