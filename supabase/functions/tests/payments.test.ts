import { assertEquals, assertExists } from 'jsr:@std/assert@1';

import { cancelOrderHandler } from '../cancel-order/handler.ts';
import { createOrderHandler } from '../create-order/handler.ts';
import { expireOrdersHandler } from '../expire-orders/handler.ts';
import { stripeWebhookHandler } from '../stripe-webhook/handler.ts';
import { syncPaymentHandler } from '../sync-payment/handler.ts';
import {
  CUSTOMER,
  DRIVER,
  FakeDatabase,
  FakeStripe,
  FakeVerifier,
  OTHER_CUSTOMER,
  PRODUCTS,
  STORE,
  fakeAuth,
  post,
  read,
} from './fakes.ts';

const [screws, tape, gloves] = PRODUCTS;
const north = (km: number) => ({ latitude: STORE.latitude + km / 111.195, longitude: STORE.longitude });

function setup() {
  const db = new FakeDatabase();
  const gateway = new FakeStripe();
  const authenticate = fakeAuth(CUSTOMER, OTHER_CUSTOMER, DRIVER);
  return {
    db,
    gateway,
    createOrder: createOrderHandler({ db, gateway, authenticate }),
    syncPayment: syncPaymentHandler({ db, gateway, authenticate }),
    cancelOrder: cancelOrderHandler({ db, gateway, authenticate }),
    webhook: stripeWebhookHandler({ db, gateway, verifier: new FakeVerifier() }),
    expireOrders: expireOrdersHandler({ db, gateway, cronSecret: 'cron-secret' }),
  };
}

let nextId = 0;
const newOrderId = () => `00000000-0000-4000-8000-${String(++nextId).padStart(12, '0')}`;

const orderRequest = (orderId: string, overrides: Record<string, unknown> = {}) => ({
  order_id: orderId,
  items: [
    { product_id: screws.id, quantity: 2 },
    { product_id: tape.id, quantity: 1 },
  ],
  dropoff: north(4.2),
  note: 'Buzzer 204',
  ...overrides,
});

const event = (id: string, type: string, object: Record<string, unknown>) =>
  post({ id, type, object }, undefined, { 'Stripe-Signature': 'valid' });

const intentEvent = (id: string, type: string, intent: { id: string; status: string; amount: number; orderId: string | null }) =>
  event(id, type, {
    id: intent.id,
    status: intent.status,
    amount: intent.amount,
    currency: 'cad',
    metadata: intent.orderId ? { order_id: intent.orderId } : {},
  });

/** Creates an order through create-order and returns its id and PaymentIntent id. */
async function placeOrder(t: ReturnType<typeof setup>, caller = CUSTOMER) {
  const orderId = newOrderId();
  const res = await read(await t.createOrder(post(orderRequest(orderId), caller)));
  assertEquals(res.status, 200, JSON.stringify(res.body));
  const pi = t.db.orders.get(orderId)!.payment.stripe_payment_intent_id;
  return { orderId, pi, total: res.body.order.total_cents as number };
}

// ---------------------------------------------------------------------------------------------
// create-order
// ---------------------------------------------------------------------------------------------

Deno.test('create-order prices the order on the server and returns the client secret', async () => {
  const t = setup();
  const orderId = newOrderId();
  const res = await read(await t.createOrder(post(orderRequest(orderId), CUSTOMER)));
  assertEquals(res.status, 200);
  assertEquals(res.body.order.status, 'pending_payment');
  assertEquals(res.body.order.items_subtotal_cents, 2547);
  assertEquals(res.body.order.delivery_fee_cents, 715);
  assertEquals(res.body.order.total_cents, 3262);
  assertEquals(res.body.client_secret, 'pi_test_1_secret_abc');
  assertEquals(t.gateway.intents.get('pi_test_1')!.amount, 3262);
  assertEquals(t.gateway.intents.get('pi_test_1')!.orderId, orderId);
});

Deno.test('create-order ignores prices and fees sent by the app', async () => {
  const t = setup();
  const res = await read(
    await t.createOrder(
      post({ ...orderRequest(newOrderId()), total_cents: 1, delivery_fee_cents: 0 }, CUSTOMER),
    ),
  );
  // Unexpected fields are refused outright.
  assertEquals(res.status, 400);
  assertEquals(res.body.error.code, 'invalid_request');
});

Deno.test('create-order with the same order id returns the same order and PaymentIntent', async () => {
  const t = setup();
  const orderId = newOrderId();
  const first = await read(await t.createOrder(post(orderRequest(orderId), CUSTOMER)));
  const second = await read(await t.createOrder(post(orderRequest(orderId), CUSTOMER)));
  assertEquals(second.status, 200);
  assertEquals(second.body.order.id, first.body.order.id);
  assertEquals(second.body.client_secret, first.body.client_secret);
  assertEquals(t.gateway.intents.size, 1);
  assertEquals(t.db.orders.size, 1);
});

Deno.test("create-order refuses another customer's order id", async () => {
  const t = setup();
  const orderId = newOrderId();
  await t.createOrder(post(orderRequest(orderId), CUSTOMER));
  const res = await read(await t.createOrder(post(orderRequest(orderId), OTHER_CUSTOMER)));
  assertEquals(res.status, 400);
  assertEquals(res.body.error.code, 'invalid_request');
});

Deno.test('create-order refuses drivers and unverified callers', async () => {
  const t = setup();
  assertEquals((await read(await t.createOrder(post(orderRequest(newOrderId()), DRIVER)))).body.error.code, 'wrong_role');
  const anonymous = await read(await t.createOrder(post(orderRequest(newOrderId()))));
  assertEquals(anonymous.status, 401);
  assertEquals(anonymous.body.error.code, 'not_verified');
});

Deno.test('create-order reports unavailable products, limits, range and note length', async () => {
  const t = setup();
  const unavailable = await read(
    await t.createOrder(post(orderRequest(newOrderId(), { items: [{ product_id: gloves.id, quantity: 1 }] }), CUSTOMER)),
  );
  assertEquals(unavailable.status, 409);
  assertEquals(unavailable.body.error, { code: 'product_unavailable', product_ids: [gloves.id] });

  const tooMany = await read(
    await t.createOrder(post(orderRequest(newOrderId(), { items: [{ product_id: tape.id, quantity: 11 }] }), CUSTOMER)),
  );
  assertEquals(tooMany.body.error.code, 'quantity_limit');

  const far = await read(await t.createOrder(post(orderRequest(newOrderId(), { dropoff: north(18.3) }), CUSTOMER)));
  assertEquals(far.body.error, { code: 'out_of_range', distance_km: 18.3, max_distance_km: 15 });

  const longNote = await read(await t.createOrder(post(orderRequest(newOrderId(), { note: 'x'.repeat(201) }), CUSTOMER)));
  assertEquals(longNote.body.error.code, 'note_too_long');

  assertEquals(t.gateway.intents.size, 0);
  assertEquals(t.db.orders.size, 0);
});

Deno.test('create-order allows at most 3 unpaid orders', async () => {
  const t = setup();
  for (let i = 0; i < 3; i++) await placeOrder(t);
  const res = await read(await t.createOrder(post(orderRequest(newOrderId()), CUSTOMER)));
  assertEquals(res.status, 409);
  assertEquals(res.body.error.code, 'too_many_unpaid');
  // Another customer is not affected.
  await placeOrder(t, OTHER_CUSTOMER);
});

Deno.test('create-order does not create the order when Stripe is unavailable, and a retry works', async () => {
  const t = setup();
  const orderId = newOrderId();
  t.gateway.down = true;
  const res = await read(await t.createOrder(post(orderRequest(orderId), CUSTOMER)));
  assertEquals(res.status, 502);
  assertEquals(res.body.error.code, 'payment_unavailable');
  assertEquals(t.db.orders.size, 0);

  t.gateway.down = false;
  const retry = await read(await t.createOrder(post(orderRequest(orderId), CUSTOMER)));
  assertEquals(retry.status, 200);
  assertEquals(t.db.orders.size, 1);
});

Deno.test('create-order rejects malformed input', async () => {
  const t = setup();
  const bad = [
    'not json',
    {},
    orderRequest('not-a-uuid'),
    orderRequest(newOrderId(), { items: [] }),
    orderRequest(newOrderId(), { items: [{ product_id: tape.id, quantity: 1, price_cents: 1 }] }),
    orderRequest(newOrderId(), { dropoff: { latitude: 91, longitude: 0 } }),
    orderRequest(newOrderId(), { dropoff: { latitude: 'x', longitude: 0 } }),
  ];
  for (const body of bad) {
    const res = await read(await t.createOrder(post(body, CUSTOMER)));
    assertEquals(res.status, 400, JSON.stringify(body));
  }
});

// ---------------------------------------------------------------------------------------------
// stripe-webhook
// ---------------------------------------------------------------------------------------------

Deno.test('webhook rejects an invalid signature', async () => {
  const t = setup();
  const { orderId, pi, total } = await placeOrder(t);
  const res = await t.webhook(
    post({ id: 'evt_1', type: 'payment_intent.succeeded', object: { id: pi, status: 'succeeded', amount: total, currency: 'cad', metadata: { order_id: orderId } } }, undefined, {
      'Stripe-Signature': 'forged',
    }),
  );
  assertEquals(res.status, 400);
  assertEquals(t.db.orders.get(orderId)!.status, 'pending_payment');
});

Deno.test('webhook confirms a matching payment, creates the delivery and assigns a driver', async () => {
  const t = setup();
  const { orderId, pi, total } = await placeOrder(t);
  const res = await read(await t.webhook(intentEvent('evt_1', 'payment_intent.succeeded', { id: pi, status: 'succeeded', amount: total, orderId })));
  assertEquals(res.body.outcome, 'confirmed');
  assertEquals(t.db.orders.get(orderId)!.status, 'paid');
  assertEquals(t.db.orders.get(orderId)!.payment.status, 'succeeded');
  assertEquals(t.db.delivery(orderId), { status: 'assigned', driver_first_name: 'Sam' });
});

Deno.test('webhook leaves the delivery unassigned when no driver is online', async () => {
  const t = setup();
  t.db.onlineDriver = null;
  const { orderId, pi, total } = await placeOrder(t);
  await t.webhook(intentEvent('evt_1', 'payment_intent.succeeded', { id: pi, status: 'succeeded', amount: total, orderId }));
  assertEquals(t.db.delivery(orderId), { status: 'unassigned', driver_first_name: null });
});

Deno.test('webhook ignores a repeated event', async () => {
  const t = setup();
  const { orderId, pi, total } = await placeOrder(t);
  const intent = { id: pi, status: 'succeeded', amount: total, orderId };
  await t.webhook(intentEvent('evt_1', 'payment_intent.succeeded', intent));
  const again = await read(await t.webhook(intentEvent('evt_1', 'payment_intent.succeeded', intent)));
  assertEquals(again.status, 200);
  assertEquals(again.body.outcome, 'duplicate');
});

Deno.test('webhook leaves a mismatched payment under review', async () => {
  const t = setup();
  const { orderId, pi, total } = await placeOrder(t);
  const res = await read(
    await t.webhook(intentEvent('evt_1', 'payment_intent.succeeded', { id: pi, status: 'succeeded', amount: total - 100, orderId })),
  );
  assertEquals(res.body.outcome, 'mismatch');
  const order = t.db.orders.get(orderId)!;
  assertEquals(order.status, 'pending_payment');
  assertEquals(order.payment.status, 'succeeded');
  assertEquals(t.db.delivery(orderId), null);

  // An order whose metadata names a different order is not confirmed either.
  const second = await placeOrder(t);
  const wrongMetadata = await read(
    await t.webhook(
      intentEvent('evt_2', 'payment_intent.succeeded', { id: second.pi, status: 'succeeded', amount: second.total, orderId: orderId }),
    ),
  );
  assertEquals(wrongMetadata.body.outcome, 'mismatch');
});

Deno.test('webhook refunds a payment that arrives after the order was cancelled', async () => {
  const t = setup();
  const { orderId, pi, total } = await placeOrder(t);
  await t.cancelOrder(post({ order_id: orderId }, CUSTOMER));
  const res = await read(await t.webhook(intentEvent('evt_1', 'payment_intent.succeeded', { id: pi, status: 'succeeded', amount: total, orderId })));
  assertEquals(res.body.outcome, 'refund_required');
  assertEquals(t.db.orders.get(orderId)!.status, 'cancelled');
  assertEquals(t.db.orders.get(orderId)!.payment.refund_status, 'pending');
  assertEquals(t.gateway.refunds, [{ paymentIntentId: pi, idempotencyKey: `refund-${pi}` }]);

  // The same event again does not refund twice.
  await t.webhook(intentEvent('evt_1', 'payment_intent.succeeded', { id: pi, status: 'succeeded', amount: total, orderId }));
  assertEquals(t.gateway.refunds.length, 1);
});

Deno.test('webhook does not let an older event undo a succeeded payment', async () => {
  const t = setup();
  const { orderId, pi, total } = await placeOrder(t);
  await t.webhook(intentEvent('evt_2', 'payment_intent.succeeded', { id: pi, status: 'succeeded', amount: total, orderId }));
  await t.webhook(intentEvent('evt_1', 'payment_intent.processing', { id: pi, status: 'processing', amount: total, orderId }));
  assertEquals(t.db.orders.get(orderId)!.payment.status, 'succeeded');
  assertEquals(t.db.orders.get(orderId)!.status, 'paid');
});

Deno.test('webhook records refund results', async () => {
  const t = setup();
  const { orderId, pi, total } = await placeOrder(t);
  await t.webhook(intentEvent('evt_1', 'payment_intent.succeeded', { id: pi, status: 'succeeded', amount: total, orderId }));
  await t.cancelOrder(post({ order_id: orderId }, CUSTOMER));
  assertEquals(t.db.orders.get(orderId)!.payment.refund_status, 'pending');

  await t.webhook(event('evt_2', 'charge.refunded', { payment_intent: pi, refunded: true }));
  assertEquals(t.db.orders.get(orderId)!.payment.refund_status, 'succeeded');

  // A later failure event cannot undo a completed refund.
  await t.webhook(event('evt_3', 'refund.failed', { payment_intent: pi, status: 'failed' }));
  assertEquals(t.db.orders.get(orderId)!.payment.refund_status, 'succeeded');
});

Deno.test('webhook records a failed refund', async () => {
  const t = setup();
  const { orderId, pi, total } = await placeOrder(t);
  await t.webhook(intentEvent('evt_1', 'payment_intent.succeeded', { id: pi, status: 'succeeded', amount: total, orderId }));
  await t.cancelOrder(post({ order_id: orderId }, CUSTOMER));
  await t.webhook(event('evt_2', 'refund.failed', { payment_intent: pi, status: 'failed' }));
  assertEquals(t.db.orders.get(orderId)!.payment.refund_status, 'failed');
});

// ---------------------------------------------------------------------------------------------
// sync-payment
// ---------------------------------------------------------------------------------------------

Deno.test('sync-payment confirms a payment when the webhook is late', async () => {
  const t = setup();
  const { orderId, pi } = await placeOrder(t);
  t.gateway.pay(pi);
  const res = await read(await t.syncPayment(post({ order_id: orderId }, CUSTOMER)));
  assertEquals(res.status, 200);
  assertEquals(res.body.order_status, 'paid');
  assertEquals(res.body.client_secret, null);
  assertExists(t.db.delivery(orderId));

  // The webhook arriving later changes nothing.
  const late = await read(
    await t.webhook(intentEvent('evt_1', 'payment_intent.succeeded', { ...t.gateway.intents.get(pi)!, orderId })),
  );
  assertEquals(late.body.outcome, 'already_paid');
});

Deno.test("sync-payment returns the client secret only for the caller's own payable order", async () => {
  const t = setup();
  const { orderId, pi } = await placeOrder(t);

  const own = await read(await t.syncPayment(post({ order_id: orderId }, CUSTOMER)));
  assertEquals(own.body.client_secret, `${pi}_secret_abc`);

  const other = await read(await t.syncPayment(post({ order_id: orderId }, OTHER_CUSTOMER)));
  assertEquals(other.status, 404);
  assertEquals(other.body.error.code, 'not_found');
  assertEquals(other.body.client_secret, undefined);
});

Deno.test('sync-payment returns no client secret after 30 minutes, even before the order expires', async () => {
  const t = setup();
  const orderId = newOrderId();
  t.gateway.seed({ id: 'pi_old', orderId });
  t.db.seedOrder({ id: orderId, paymentIntentId: 'pi_old', payment_due_at: new Date(Date.now() - 1000).toISOString() });
  const res = await read(await t.syncPayment(post({ order_id: orderId }, CUSTOMER)));
  assertEquals(res.body.order_status, 'pending_payment');
  assertEquals(res.body.client_secret, null);
});

Deno.test('sync-payment returns no client secret for cancelled orders', async () => {
  const t = setup();
  const { orderId } = await placeOrder(t);
  await t.cancelOrder(post({ order_id: orderId }, CUSTOMER));
  const res = await read(await t.syncPayment(post({ order_id: orderId }, CUSTOMER)));
  assertEquals(res.body.order_status, 'cancelled');
  assertEquals(res.body.client_secret, null);
});

// ---------------------------------------------------------------------------------------------
// cancel-order
// ---------------------------------------------------------------------------------------------

Deno.test('cancelling an unpaid order cancels the PaymentIntent and charges nothing', async () => {
  const t = setup();
  const { orderId, pi } = await placeOrder(t);
  const res = await read(await t.cancelOrder(post({ order_id: orderId }, CUSTOMER)));
  assertEquals(res.body.status, 'cancelled');
  assertEquals(t.db.orders.get(orderId)!.status, 'cancelled');
  assertEquals(t.db.orders.get(orderId)!.payment.refund_status, 'none');
  assertEquals(t.gateway.intents.get(pi)!.status, 'canceled');
  assertEquals(t.gateway.refunds.length, 0);
});

Deno.test('cancelling an unpaid order whose payment just went through refunds it', async () => {
  const t = setup();
  const { orderId, pi } = await placeOrder(t);
  t.gateway.pay(pi); // Paid, but no webhook yet.
  await t.cancelOrder(post({ order_id: orderId }, CUSTOMER));
  assertEquals(t.db.orders.get(orderId)!.status, 'cancelled');
  assertEquals(t.db.orders.get(orderId)!.payment.refund_status, 'pending');
  assertEquals(t.gateway.refunds.length, 1);
});

Deno.test('cancelling a paid order before pickup cancels the delivery and refunds in full', async () => {
  const t = setup();
  const { orderId, pi, total } = await placeOrder(t);
  await t.webhook(intentEvent('evt_1', 'payment_intent.succeeded', { id: pi, status: 'succeeded', amount: total, orderId }));
  const res = await read(await t.cancelOrder(post({ order_id: orderId }, CUSTOMER)));
  assertEquals(res.body.status, 'cancelled');
  assertEquals(t.db.delivery(orderId)!.status, 'cancelled');
  assertEquals(t.db.orders.get(orderId)!.payment.refund_status, 'pending');
  assertEquals(t.gateway.refunds, [{ paymentIntentId: pi, idempotencyKey: `refund-${pi}` }]);
});

Deno.test('cancelling after pickup is refused', async () => {
  const t = setup();
  const { orderId, pi, total } = await placeOrder(t);
  await t.webhook(intentEvent('evt_1', 'payment_intent.succeeded', { id: pi, status: 'succeeded', amount: total, orderId }));
  t.db.orders.get(orderId)!.delivery!.status = 'picked_up';
  const res = await read(await t.cancelOrder(post({ order_id: orderId }, CUSTOMER)));
  assertEquals(res.status, 409);
  assertEquals(res.body.error, { code: 'picked_up', driver_first_name: 'Sam' });
  assertEquals(t.db.orders.get(orderId)!.status, 'paid');
  assertEquals(t.gateway.refunds.length, 0);
});

Deno.test('repeated cancellations refund only once', async () => {
  const t = setup();
  const { orderId, pi, total } = await placeOrder(t);
  await t.webhook(intentEvent('evt_1', 'payment_intent.succeeded', { id: pi, status: 'succeeded', amount: total, orderId }));
  const first = await read(await t.cancelOrder(post({ order_id: orderId }, CUSTOMER)));
  const second = await read(await t.cancelOrder(post({ order_id: orderId }, CUSTOMER)));
  assertEquals(first.body.status, 'cancelled');
  assertEquals(second.body.status, 'cancelled');
  assertEquals(t.gateway.refunds.length, 1);
});

Deno.test('a refund that Stripe refuses is marked as failed', async () => {
  const t = setup();
  const { orderId, pi, total } = await placeOrder(t);
  await t.webhook(intentEvent('evt_1', 'payment_intent.succeeded', { id: pi, status: 'succeeded', amount: total, orderId }));
  t.gateway.refundFails = true;
  await t.cancelOrder(post({ order_id: orderId }, CUSTOMER));
  assertEquals(t.db.orders.get(orderId)!.payment.refund_status, 'failed');
});

Deno.test('an order under review can be cancelled for a full refund', async () => {
  const t = setup();
  const { orderId, pi, total } = await placeOrder(t);
  await t.webhook(intentEvent('evt_1', 'payment_intent.succeeded', { id: pi, status: 'succeeded', amount: total - 1, orderId }));
  await t.cancelOrder(post({ order_id: orderId }, CUSTOMER));
  assertEquals(t.db.orders.get(orderId)!.status, 'cancelled');
  assertEquals(t.gateway.refunds.length, 1);
});

Deno.test("customers cannot cancel another customer's order", async () => {
  const t = setup();
  const { orderId } = await placeOrder(t);
  const res = await read(await t.cancelOrder(post({ order_id: orderId }, OTHER_CUSTOMER)));
  assertEquals(res.status, 404);
  assertEquals(t.db.orders.get(orderId)!.status, 'pending_payment');
});

Deno.test('an expired order cannot be cancelled', async () => {
  const t = setup();
  const orderId = newOrderId();
  t.db.seedOrder({ id: orderId, paymentIntentId: 'pi_x', status: 'expired' });
  const res = await read(await t.cancelOrder(post({ order_id: orderId }, CUSTOMER)));
  assertEquals(res.status, 409);
  assertEquals(res.body.error.code, 'order_changed');
});

// ---------------------------------------------------------------------------------------------
// expire-orders
// ---------------------------------------------------------------------------------------------

Deno.test('expire-orders requires the cron secret', async () => {
  const t = setup();
  assertEquals((await t.expireOrders(post({}, 'wrong'))).status, 401);
  assertEquals((await t.expireOrders(post({}))).status, 401);
});

Deno.test('expire-orders expires unpaid orders after 30 minutes and skips orders under review', async () => {
  const t = setup();
  const past = new Date(Date.now() - 1000).toISOString();
  t.gateway.seed({ id: 'pi_due', orderId: 'due' });
  t.gateway.seed({ id: 'pi_review', orderId: 'review', status: 'succeeded' });
  t.gateway.seed({ id: 'pi_fresh', orderId: 'fresh' });
  t.db.seedOrder({ id: 'due', paymentIntentId: 'pi_due', payment_due_at: past });
  t.db.seedOrder({
    id: 'review',
    paymentIntentId: 'pi_review',
    payment_due_at: past,
    payment: { stripe_payment_intent_id: 'pi_review', status: 'succeeded', refund_status: 'none', amount_cents: 2212 },
  });
  t.db.seedOrder({ id: 'fresh', paymentIntentId: 'pi_fresh' });

  const res = await read(await t.expireOrders(post({}, 'cron-secret')));
  assertEquals(res.body.expired, 1);
  assertEquals(t.db.orders.get('due')!.status, 'expired');
  assertEquals(t.gateway.intents.get('pi_due')!.status, 'canceled');
  assertEquals(t.db.orders.get('review')!.status, 'pending_payment');
  assertEquals(t.db.orders.get('fresh')!.status, 'pending_payment');
});

Deno.test('expire-orders refunds a payment that went through just before expiry', async () => {
  const t = setup();
  t.gateway.seed({ id: 'pi_late', orderId: 'late', status: 'succeeded' });
  t.db.seedOrder({ id: 'late', paymentIntentId: 'pi_late', payment_due_at: new Date(Date.now() - 1000).toISOString() });
  await t.expireOrders(post({}, 'cron-secret'));
  assertEquals(t.db.orders.get('late')!.status, 'expired');
  assertEquals(t.db.orders.get('late')!.payment.refund_status, 'pending');
  assertEquals(t.gateway.refunds.length, 1);
});
