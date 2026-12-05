import { fail, json } from '../_shared/http.ts';
import { intentFromObject, requestRefund } from '../_shared/payments.ts';
import type { Database, PaymentGateway, WebhookVerifier } from '../_shared/ports.ts';

type Deps = { db: Database; gateway: PaymentGateway; verifier: WebhookVerifier };

const PAYMENT_INTENT_EVENTS = new Set([
  'payment_intent.succeeded',
  'payment_intent.processing',
  'payment_intent.payment_failed',
  'payment_intent.requires_action',
  'payment_intent.canceled',
]);

/**
 * stripe-webhook: receives payment and refund events (PLAN.md Section 4.2, step 4). Events are
 * processed once, in the same transaction as the change they cause. A failure returns 500, so
 * Stripe sends the event again.
 */
export function stripeWebhookHandler(deps: Deps) {
  return async (req: Request): Promise<Response> => {
    const raw = await req.text();
    let event;
    try {
      event = await deps.verifier.verify(raw, req.headers.get('Stripe-Signature'));
    } catch (error) {
      console.warn('Rejected webhook:', error instanceof Error ? error.message : error);
      return fail(400, 'invalid_signature');
    }
    const ref = { id: event.id, type: event.type };

    if (PAYMENT_INTENT_EVENTS.has(event.type)) {
      const intent = intentFromObject(event.object);
      const outcome = await deps.db.applyPaymentIntent(ref, intent, event.type === 'payment_intent.payment_failed');
      if (outcome === 'refund_required') await requestRefund(deps, intent.id);
      return json(200, { received: true, outcome });
    }

    if (event.type === 'charge.refunded') {
      // Every refund is a full refund, so a fully refunded charge means the refund succeeded.
      const paymentIntentId = event.object.payment_intent;
      if (typeof paymentIntentId === 'string' && event.object.refunded === true) {
        const outcome = await deps.db.applyRefund(ref, paymentIntentId, 'succeeded');
        return json(200, { received: true, outcome });
      }
      return json(200, { received: true, outcome: 'ignored' });
    }

    if (event.type === 'refund.failed' || (event.type === 'refund.updated' && event.object.status === 'failed')) {
      const paymentIntentId = event.object.payment_intent;
      if (typeof paymentIntentId === 'string') {
        const outcome = await deps.db.applyRefund(ref, paymentIntentId, 'failed');
        return json(200, { received: true, outcome });
      }
    }

    return json(200, { received: true, outcome: 'ignored' });
  };
}
