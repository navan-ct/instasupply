import { fail, hasOnlyKeys, isUuid, json, readJsonObject } from '../_shared/http.ts';
import type { PushDelivery, PushEvent, PushMessage, PushSender, PushStore } from '../_shared/ports.ts';
import { sameSecret } from '../_shared/secret.ts';

type Deps = { store: PushStore; sender: PushSender; secret: string };

/** The short order reference the customer and the driver both see: "#7F3A2C" (UX.md Section 4.6). */
export function orderNumber(orderId: string): string {
  return `#${orderId.replace(/-/g, '').slice(0, 6).toUpperCase()}`;
}

/** The notification texts (UX.md Section 8.1). */
export function buildMessage(event: PushEvent, delivery: PushDelivery): PushMessage {
  const number = orderNumber(delivery.order_id);
  const data = { delivery_id: delivery.id, order_id: delivery.order_id, event };
  return event === 'assigned'
    ? { title: 'New delivery', body: `Order ${number} for ${delivery.customer_first_name}. Tap to view.`, data }
    : { title: 'Delivery cancelled', body: `Order ${number} was cancelled. Don't pick it up.`, data };
}

/**
 * send-push: called by a database trigger through pg_net when a delivery is assigned to a driver,
 * or an assigned delivery is cancelled (PLAN.md Section 5.3). Sends an FCM notification to each of
 * the driver's Android devices, and removes tokens that FCM no longer accepts.
 *
 * The request carries only the delivery id and the event. Everything else is read from the
 * database, so the notification always matches the delivery's current state.
 */
export function sendPushHandler(deps: Deps) {
  return async (req: Request): Promise<Response> => {
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/, '');
    if (!sameSecret(token, deps.secret)) return fail(401, 'unauthorized');

    const body = await readJsonObject(req);
    if (
      !body ||
      !hasOnlyKeys(body, ['delivery_id', 'event']) ||
      !isUuid(body.delivery_id) ||
      (body.event !== 'assigned' && body.event !== 'cancelled')
    ) {
      return fail(400, 'invalid_request');
    }
    const event = body.event as PushEvent;

    const delivery = await deps.store.getDelivery(body.delivery_id.toLowerCase());
    if (!delivery || !delivery.driver_id) return json(200, { sent: 0, skipped: 'no_driver' });

    // An assignment that was cancelled before the push went out is reported by its own push.
    const current =
      event === 'assigned'
        ? delivery.status === 'assigned' || delivery.status === 'picked_up' || delivery.status === 'delivered'
        : delivery.status === 'cancelled';
    if (!current) return json(200, { sent: 0, skipped: 'out_of_date' });

    const tokens = await deps.store.getTokens(delivery.driver_id);
    const message = buildMessage(event, delivery);
    let sent = 0;
    let removed = 0;
    for (const deviceToken of tokens) {
      const result = await deps.sender.send(deviceToken, message);
      if (result === 'sent') sent++;
      if (result === 'invalid_token') {
        await deps.store.deleteToken(deviceToken);
        removed++;
      }
    }
    return json(200, { sent, removed, devices: tokens.length });
  };
}
