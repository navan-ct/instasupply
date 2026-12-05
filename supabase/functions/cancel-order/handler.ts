import { fail, hasOnlyKeys, isUuid, json, readJsonObject, requireCaller } from '../_shared/http.ts';
import { cancelOrRefundIntent, requestRefund } from '../_shared/payments.ts';
import type { Authenticate, Database, PaymentGateway } from '../_shared/ports.ts';

type Deps = { db: Database; gateway: PaymentGateway; authenticate: Authenticate };

/**
 * cancel-order: cancels an order before pickup, and refunds the payment in full when there is one
 * (PLAN.md Section 4.2, step 7).
 */
export function cancelOrderHandler(deps: Deps) {
  return async (req: Request): Promise<Response> => {
    const caller = await requireCaller(req, deps.authenticate, 'customer');
    if (caller instanceof Response) return caller;

    const body = await readJsonObject(req);
    if (!body || !hasOnlyKeys(body, ['order_id']) || !isUuid(body.order_id)) return fail(400, 'invalid_request');

    const result = await deps.db.cancelOrder(body.order_id.toLowerCase(), caller.userId);

    switch (result.outcome) {
      case 'not_found':
        return fail(404, 'not_found');
      case 'already_cancelled':
        return json(200, { status: 'cancelled' });
      case 'not_cancellable':
        return fail(409, 'order_changed');
      case 'picked_up':
        return fail(409, 'picked_up', { driver_first_name: result.driverFirstName });
      case 'cancelled':
        // Not paid yet. If the payment went through meanwhile, it is refunded.
        await cancelOrRefundIntent(deps, result.paymentIntentId!);
        return json(200, { status: 'cancelled' });
      case 'refund_required':
        await requestRefund(deps, result.paymentIntentId!);
        return json(200, { status: 'cancelled' });
    }
  };
}
