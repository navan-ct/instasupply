import { fail, json } from '../_shared/http.ts';
import { cancelOrRefundIntent } from '../_shared/payments.ts';
import type { Database, PaymentGateway } from '../_shared/ports.ts';

type Deps = { db: Database; gateway: PaymentGateway; cronSecret: string };

function sameSecret(a: string, b: string): boolean {
  if (!a || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * expire-orders: called by pg_cron every 5 minutes. Expires orders unpaid for 30 minutes, except
 * orders whose payment is under review, and cancels their PaymentIntents (PLAN.md Section 4.2,
 * step 8).
 */
export function expireOrdersHandler(deps: Deps) {
  return async (req: Request): Promise<Response> => {
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/, '');
    if (!sameSecret(token, deps.cronSecret)) return fail(401, 'unauthorized');

    const expired = await deps.db.expireDueOrders();
    for (const { paymentIntentId } of expired) {
      await cancelOrRefundIntent(deps, paymentIntentId);
    }
    return json(200, { expired: expired.length });
  };
}
