import { fail, hasOnlyKeys, isUuid, json, readJsonObject, requireCaller } from '../_shared/http.ts';
import { canPay } from '../_shared/payments.ts';
import { MAX_NOTE_LENGTH, quoteOrder, type CartLine } from '../_shared/pricing.ts';
import type { Authenticate, Database, OrderRecord, PaymentGateway } from '../_shared/ports.ts';

export const MAX_UNPAID_ORDERS = 3;

type Deps = { db: Database; gateway: PaymentGateway; authenticate: Authenticate; now?: () => Date };

type Input = {
  order_id: string;
  items: CartLine[];
  dropoff: { latitude: number; longitude: number };
  note: string;
};

/** Validates the request body and rejects unexpected fields (PLAN.md Section 6). */
export function parseInput(body: Record<string, unknown> | null): Input | null {
  if (!body || !hasOnlyKeys(body, ['order_id', 'items', 'dropoff'], ['note'])) return null;
  const { order_id, items, dropoff } = body;
  const note = body.note ?? '';
  if (!isUuid(order_id) || typeof note !== 'string' || note.length > 1000) return null;
  if (!Array.isArray(items) || items.length === 0 || items.length > 20) return null;
  const lines: CartLine[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object' || !hasOnlyKeys(item, ['product_id', 'quantity'])) return null;
    if (!isUuid(item.product_id) || typeof item.quantity !== 'number') return null;
    lines.push({ product_id: item.product_id.toLowerCase(), quantity: item.quantity });
  }
  if (!dropoff || typeof dropoff !== 'object' || Array.isArray(dropoff)) return null;
  const point = dropoff as Record<string, unknown>;
  if (!hasOnlyKeys(point, ['latitude', 'longitude'])) return null;
  const { latitude, longitude } = point;
  if (typeof latitude !== 'number' || typeof longitude !== 'number') return null;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
    return null;
  }
  return { order_id: order_id.toLowerCase(), items: lines, dropoff: { latitude, longitude }, note: note.trim() };
}

function orderBody(order: OrderRecord, clientSecret: string | null) {
  return {
    order: {
      id: order.id,
      status: order.status,
      item_count: order.item_count,
      items_subtotal_cents: order.items_subtotal_cents,
      delivery_distance_km: order.delivery_distance_km,
      delivery_fee_cents: order.delivery_fee_cents,
      total_cents: order.total_cents,
      payment_due_at: order.payment_due_at,
    },
    client_secret: clientSecret,
  };
}

/**
 * create-order: checks the cart and the drop-off point, prices the order on the server, creates
 * the Stripe PaymentIntent and saves the order as `pending_payment` (PLAN.md Section 4.2, step 1).
 * Sending the same order id again returns the same order and PaymentIntent.
 */
export function createOrderHandler(deps: Deps) {
  const now = deps.now ?? (() => new Date());

  /** Returns an existing order with the client secret of its PaymentIntent while it can be paid. */
  const existingOrder = async (order: OrderRecord) => {
    let secret: string | null = null;
    try {
      const intent = await deps.gateway.retrievePaymentIntent(order.payment.stripe_payment_intent_id);
      if (canPay(order, intent.status, now())) secret = intent.clientSecret;
    } catch {
      // The order exists; the app can open the payment form later from the order screen.
    }
    return json(200, orderBody(order, secret));
  };

  return async (req: Request): Promise<Response> => {
    const caller = await requireCaller(req, deps.authenticate, 'customer');
    if (caller instanceof Response) return caller;

    const input = parseInput(await readJsonObject(req));
    if (!input) return fail(400, 'invalid_request');

    const existing = await deps.db.getOrder(input.order_id);
    if (existing) {
      return existing.customer_id === caller.userId ? existingOrder(existing) : fail(400, 'invalid_request');
    }

    if (input.note.length > MAX_NOTE_LENGTH) return fail(422, 'note_too_long');

    const [store, products] = await Promise.all([
      deps.db.getStore(),
      deps.db.getProducts(input.items.map((i) => i.product_id)),
    ]);
    const priced = quoteOrder(input.items, products, store, input.dropoff, input.note);
    if (!priced.ok) {
      const { code, ...extra } = priced.error;
      return fail(code === 'product_unavailable' ? 409 : 422, code, extra);
    }
    const quote = priced.quote;

    if ((await deps.db.countUnpaidOrders(caller.userId)) >= MAX_UNPAID_ORDERS) {
      return fail(409, 'too_many_unpaid');
    }

    let intent;
    try {
      intent = await deps.gateway.createPaymentIntent({
        orderId: input.order_id,
        customerId: caller.userId,
        amountCents: quote.total_cents,
        // The amount is part of the key, so a retry after a price change gets its own PaymentIntent.
        idempotencyKey: `create-order-${input.order_id}-${quote.total_cents}`,
      });
    } catch (error) {
      console.error('Could not create PaymentIntent:', error);
      return fail(502, 'payment_unavailable');
    }

    const result = await deps.db.createOrderRecord({
      orderId: input.order_id,
      customerId: caller.userId,
      items: quote.lines,
      itemsSubtotalCents: quote.items_subtotal_cents,
      distanceKm: quote.delivery_distance_km,
      deliveryFeeCents: quote.delivery_fee_cents,
      totalCents: quote.total_cents,
      dropoff: input.dropoff,
      note: input.note,
      paymentIntentId: intent.id,
    });

    if (result === 'too_many_unpaid' || result === 'conflict') {
      await deps.gateway.cancelPaymentIntent(intent.id).catch(() => undefined);
      return result === 'conflict' ? fail(400, 'invalid_request') : fail(409, 'too_many_unpaid');
    }

    const order = await deps.db.getOrder(input.order_id);
    if (!order) throw new Error(`Order ${input.order_id} missing after create`);
    if (result === 'exists') return existingOrder(order);
    return json(200, orderBody(order, intent.clientSecret));
  };
}
