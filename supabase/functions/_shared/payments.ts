import type { Database, OrderRecord, PaymentGateway, PaymentIntentState } from './ports.ts';

/** PaymentIntent statuses in which the customer can still pay with PaymentSheet. */
const PAYABLE_INTENT_STATUSES = new Set(['requires_payment_method', 'requires_confirmation', 'requires_action']);

/**
 * True while the customer can pay for the order: it is unpaid, no payment has gone through, and
 * 30 minutes have not passed, even if expire-orders has not run yet (PLAN.md Section 4.2, step 6).
 */
export function canPay(order: OrderRecord, intentStatus: string, now: Date): boolean {
  return (
    order.status === 'pending_payment' &&
    order.payment.status !== 'succeeded' &&
    PAYABLE_INTENT_STATUSES.has(intentStatus) &&
    now.getTime() < new Date(order.payment_due_at).getTime()
  );
}

/** Reads the fields the backend uses from a PaymentIntent object in a webhook event. */
export function intentFromObject(object: Record<string, unknown>): PaymentIntentState {
  const metadata = (object.metadata ?? {}) as Record<string, string>;
  return {
    id: String(object.id),
    status: String(object.status),
    amount: Number(object.amount),
    currency: String(object.currency),
    orderId: metadata.order_id ?? null,
    clientSecret: null,
  };
}

/**
 * Asks Stripe for a full refund. The idempotency key makes repeated requests safe. If Stripe
 * refuses, the refund is marked as failed and logged for follow-up (PLAN.md Section 4.3).
 */
export async function requestRefund(
  deps: { db: Database; gateway: PaymentGateway },
  paymentIntentId: string,
): Promise<void> {
  try {
    await deps.gateway.refund({ paymentIntentId, idempotencyKey: `refund-${paymentIntentId}` });
  } catch (error) {
    console.error(`Refund request failed for ${paymentIntentId}:`, error);
    await deps.db.markRefundFailed(paymentIntentId);
  }
}

/**
 * Cancels the PaymentIntent of an order that was cancelled or expired before it was paid. If the
 * payment went through in the meantime, it is recorded and refunded.
 */
export async function cancelOrRefundIntent(
  deps: { db: Database; gateway: PaymentGateway },
  paymentIntentId: string,
): Promise<void> {
  try {
    await deps.gateway.cancelPaymentIntent(paymentIntentId);
    return;
  } catch {
    // The PaymentIntent may have succeeded or already been cancelled. Check its real state.
  }
  let intent: PaymentIntentState;
  try {
    intent = await deps.gateway.retrievePaymentIntent(paymentIntentId);
  } catch (error) {
    // Stripe is unreachable. If the payment succeeds later, the webhook refunds it.
    console.error(`Could not cancel or read ${paymentIntentId}:`, error);
    return;
  }
  if (intent.status !== 'succeeded') return;
  const outcome = await deps.db.applyPaymentIntent(null, intent);
  if (outcome === 'refund_required') await requestRefund(deps, paymentIntentId);
}
