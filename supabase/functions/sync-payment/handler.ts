import { fail, hasOnlyKeys, isUuid, json, readJsonObject, requireCaller } from '../_shared/http.ts';
import { canPay, requestRefund } from '../_shared/payments.ts';
import type { Authenticate, Database, PaymentGateway } from '../_shared/ports.ts';

type Deps = { db: Database; gateway: PaymentGateway; authenticate: Authenticate; now?: () => Date };

/**
 * sync-payment: asks Stripe for the current state of an order's payment and confirms the order if
 * the payment has succeeded. For an order that can still be paid, returns the client secret of its
 * PaymentIntent, and only for the caller's own order (PLAN.md Section 4.2, steps 5 and 6).
 */
export function syncPaymentHandler(deps: Deps) {
  const now = deps.now ?? (() => new Date());

  return async (req: Request): Promise<Response> => {
    const caller = await requireCaller(req, deps.authenticate, 'customer');
    if (caller instanceof Response) return caller;

    const body = await readJsonObject(req);
    if (!body || !hasOnlyKeys(body, ['order_id']) || !isUuid(body.order_id)) return fail(400, 'invalid_request');

    const order = await deps.db.getOrder(body.order_id.toLowerCase());
    // Another customer's order looks the same as a missing one.
    if (!order || order.customer_id !== caller.userId) return fail(404, 'not_found');

    let intent;
    try {
      intent = await deps.gateway.retrievePaymentIntent(order.payment.stripe_payment_intent_id);
    } catch (error) {
      console.error('Could not read PaymentIntent:', error);
      return fail(502, 'payment_unavailable');
    }

    const outcome = await deps.db.applyPaymentIntent(null, intent);
    if (outcome === 'refund_required') await requestRefund(deps, intent.id);

    const current = (await deps.db.getOrder(order.id))!;
    return json(200, {
      order_status: current.status,
      payment_status: current.payment.status,
      refund_status: current.payment.refund_status,
      client_secret: canPay(current, intent.status, now()) ? intent.clientSecret : null,
    });
  };
}
