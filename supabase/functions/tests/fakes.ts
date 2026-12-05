/**
 * In-memory stand-ins for Postgres and Stripe. The fake database follows the same rules as the SQL
 * functions in supabase/migrations (status checks, event ids recorded once, refunds marked pending),
 * so the handlers can be tested without a network.
 */
import type { Product, Store } from '../_shared/pricing.ts';
import {
  AuthError,
  GatewayError,
  type ApplyOutcome,
  type Authenticate,
  type Caller,
  type CancelOutcome,
  type Database,
  type NewOrder,
  type OrderRecord,
  type PaymentGateway,
  type PaymentIntentState,
  type RefundStatus,
  type WebhookEvent,
  type WebhookVerifier,
} from '../_shared/ports.ts';

export const STORE: Store = {
  latitude: 43.6446,
  longitude: -79.3972,
  base_fee_cents: 299,
  fee_per_km_cents: 99,
  max_distance_km: 15,
};

export const PRODUCTS: Product[] = [
  { id: '11111111-1111-4111-8111-111111111111', name: 'Drywall Screws', price_cents: 899, is_available: true },
  { id: '22222222-2222-4222-8222-222222222222', name: "Painter's Tape", price_cents: 749, is_available: true },
  { id: '33333333-3333-4333-8333-333333333333', name: 'Work Gloves', price_cents: 1499, is_available: false },
];

export const CUSTOMER: Caller = { userId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', role: 'customer', firstName: 'Olivia' };
export const OTHER_CUSTOMER: Caller = { userId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', role: 'customer', firstName: 'Alex' };
export const DRIVER: Caller = { userId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', role: 'driver', firstName: 'Sam' };

type DeliveryStatus = 'unassigned' | 'assigned' | 'picked_up' | 'delivered' | 'cancelled';

type StoredOrder = Omit<OrderRecord, 'payment'> & {
  payment: OrderRecord['payment'];
  delivery: { status: DeliveryStatus; driver_first_name: string | null } | null;
};

export class FakeDatabase implements Database {
  store = STORE;
  products = PRODUCTS.map((p) => ({ ...p }));
  orders = new Map<string, StoredOrder>();
  events = new Set<string>();
  /** When set, the next delivery is assigned to this driver. */
  onlineDriver: string | null = 'Sam';
  calls: string[] = [];

  async getStore() {
    return this.store;
  }

  async getProducts(ids: string[]) {
    return this.products.filter((p) => ids.includes(p.id));
  }

  async getOrder(orderId: string): Promise<OrderRecord | null> {
    const order = this.orders.get(orderId);
    if (!order) return null;
    const { delivery: _delivery, ...rest } = structuredClone(order);
    return rest;
  }

  async countUnpaidOrders(customerId: string) {
    const now = Date.now();
    return [...this.orders.values()].filter(
      (o) =>
        o.customer_id === customerId &&
        o.status === 'pending_payment' &&
        new Date(o.payment_due_at).getTime() > now &&
        o.payment.status !== 'succeeded',
    ).length;
  }

  async createOrderRecord(order: NewOrder) {
    this.calls.push(`createOrderRecord:${order.orderId}`);
    const existing = this.orders.get(order.orderId);
    if (existing) return existing.customer_id === order.customerId ? 'exists' : 'conflict';
    if ((await this.countUnpaidOrders(order.customerId)) >= 3) return 'too_many_unpaid';
    this.orders.set(order.orderId, {
      id: order.orderId,
      customer_id: order.customerId,
      status: 'pending_payment',
      item_count: order.items.reduce((n, i) => n + i.quantity, 0),
      items_subtotal_cents: order.itemsSubtotalCents,
      delivery_distance_km: order.distanceKm,
      delivery_fee_cents: order.deliveryFeeCents,
      total_cents: order.totalCents,
      payment_due_at: new Date(Date.now() + 30 * 60_000).toISOString(),
      payment: {
        stripe_payment_intent_id: order.paymentIntentId,
        status: 'requires_payment_method',
        refund_status: 'none',
        amount_cents: order.totalCents,
      },
      delivery: null,
    });
    return 'created';
  }

  /** Adds an order directly, for tests that start from a given state. */
  seedOrder(partial: Partial<StoredOrder> & { id: string; paymentIntentId: string; total?: number }) {
    const total = partial.total ?? 2212;
    this.orders.set(partial.id, {
      id: partial.id,
      customer_id: partial.customer_id ?? CUSTOMER.userId,
      status: partial.status ?? 'pending_payment',
      item_count: 3,
      items_subtotal_cents: total - 715,
      delivery_distance_km: 4.2,
      delivery_fee_cents: 715,
      total_cents: total,
      payment_due_at: partial.payment_due_at ?? new Date(Date.now() + 30 * 60_000).toISOString(),
      payment: {
        stripe_payment_intent_id: partial.paymentIntentId,
        status: 'requires_payment_method',
        refund_status: 'none',
        amount_cents: total,
        ...partial.payment,
      },
      delivery: partial.delivery ?? null,
    });
  }

  private findByIntent(id: string) {
    return [...this.orders.values()].find((o) => o.payment.stripe_payment_intent_id === id);
  }

  private recordEvent(event: { id: string; type: string } | null): boolean {
    if (!event) return true;
    if (this.events.has(event.id)) return false;
    this.events.add(event.id);
    return true;
  }

  async applyPaymentIntent(
    event: { id: string; type: string } | null,
    intent: PaymentIntentState,
    paymentFailed = false,
  ): Promise<ApplyOutcome> {
    if (!this.recordEvent(event)) return 'duplicate';
    const order = this.findByIntent(intent.id);
    if (!order) return 'unknown';
    if (order.payment.status !== 'succeeded') order.payment.status = intent.status;
    if (paymentFailed) this.calls.push(`paymentFailed:${order.id}`);
    if (intent.status !== 'succeeded') return 'recorded';
    if (order.status === 'paid') return 'already_paid';
    if (order.status === 'cancelled' || order.status === 'expired') {
      if (order.payment.refund_status === 'none') {
        order.payment.refund_status = 'pending';
        return 'refund_required';
      }
      return 'recorded';
    }
    if (intent.amount !== order.total_cents || intent.currency !== 'cad' || intent.orderId !== order.id) {
      return 'mismatch';
    }
    order.status = 'paid';
    order.delivery = this.onlineDriver
      ? { status: 'assigned', driver_first_name: this.onlineDriver }
      : { status: 'unassigned', driver_first_name: null };
    return 'confirmed';
  }

  async applyRefund(event: { id: string; type: string } | null, paymentIntentId: string, status: 'succeeded' | 'failed') {
    if (!this.recordEvent(event)) return 'duplicate';
    const order = this.findByIntent(paymentIntentId);
    if (!order) return 'unknown';
    const current: RefundStatus = order.payment.refund_status;
    if (current === 'pending' || (current === 'failed' && status === 'succeeded')) {
      order.payment.refund_status = status;
    }
    return 'recorded';
  }

  async cancelOrder(orderId: string, customerId: string): Promise<CancelOutcome> {
    const order = this.orders.get(orderId);
    const none = { paymentIntentId: null, refundAmountCents: null, driverFirstName: null };
    if (!order || order.customer_id !== customerId) return { outcome: 'not_found', ...none };
    const pi = order.payment.stripe_payment_intent_id;
    if (order.status === 'cancelled') return { ...none, outcome: 'already_cancelled', paymentIntentId: pi };
    if (order.status === 'expired') return { ...none, outcome: 'not_cancellable', paymentIntentId: pi };
    if (order.status === 'paid') {
      const delivery = order.delivery!;
      if (delivery.status !== 'unassigned' && delivery.status !== 'assigned') {
        return { ...none, outcome: 'picked_up', paymentIntentId: pi, driverFirstName: delivery.driver_first_name };
      }
      delivery.status = 'cancelled';
    }
    order.status = 'cancelled';
    if (order.payment.status === 'succeeded') {
      if (order.payment.refund_status === 'none') order.payment.refund_status = 'pending';
      return { ...none, outcome: 'refund_required', paymentIntentId: pi, refundAmountCents: order.payment.amount_cents };
    }
    return { ...none, outcome: 'cancelled', paymentIntentId: pi };
  }

  async markRefundFailed(paymentIntentId: string) {
    const order = this.findByIntent(paymentIntentId);
    if (order?.payment.refund_status === 'pending') order.payment.refund_status = 'failed';
  }

  async expireDueOrders() {
    const now = Date.now();
    const expired: { orderId: string; paymentIntentId: string }[] = [];
    for (const order of this.orders.values()) {
      if (
        order.status === 'pending_payment' &&
        new Date(order.payment_due_at).getTime() <= now &&
        order.payment.status !== 'succeeded'
      ) {
        order.status = 'expired';
        expired.push({ orderId: order.id, paymentIntentId: order.payment.stripe_payment_intent_id });
      }
    }
    return expired;
  }

  /** The delivery created for an order, if any. */
  delivery(orderId: string) {
    return this.orders.get(orderId)?.delivery ?? null;
  }
}

export class FakeStripe implements PaymentGateway {
  intents = new Map<string, PaymentIntentState>();
  idempotency = new Map<string, string>();
  refunds: { paymentIntentId: string; idempotencyKey: string }[] = [];
  refundKeys = new Set<string>();
  /** Makes the next calls fail as if Stripe were unreachable. */
  down = false;
  refundFails = false;
  private counter = 0;

  async createPaymentIntent(input: { orderId: string; customerId: string; amountCents: number; idempotencyKey: string }) {
    if (this.down) throw new GatewayError('Stripe is unavailable', true);
    const existingId = this.idempotency.get(input.idempotencyKey);
    if (existingId) return { ...this.intents.get(existingId)! };
    const id = `pi_test_${++this.counter}`;
    const intent: PaymentIntentState = {
      id,
      status: 'requires_payment_method',
      amount: input.amountCents,
      currency: 'cad',
      orderId: input.orderId,
      clientSecret: `${id}_secret_abc`,
    };
    this.intents.set(id, intent);
    this.idempotency.set(input.idempotencyKey, id);
    return { ...intent };
  }

  async retrievePaymentIntent(id: string) {
    if (this.down) throw new GatewayError('Stripe is unavailable', true);
    const intent = this.intents.get(id);
    if (!intent) throw new GatewayError('No such PaymentIntent', false, 'resource_missing');
    return { ...intent };
  }

  async cancelPaymentIntent(id: string) {
    if (this.down) throw new GatewayError('Stripe is unavailable', true);
    const intent = this.intents.get(id);
    if (!intent) throw new GatewayError('No such PaymentIntent', false, 'resource_missing');
    if (intent.status === 'succeeded' || intent.status === 'canceled') {
      throw new GatewayError(`Cannot cancel a ${intent.status} PaymentIntent`, false, 'payment_intent_unexpected_state');
    }
    intent.status = 'canceled';
    return { ...intent };
  }

  async refund(input: { paymentIntentId: string; idempotencyKey: string }) {
    if (this.down || this.refundFails) throw new GatewayError('Refund failed', true);
    // A repeated key returns the first refund instead of creating another.
    if (this.refundKeys.has(input.idempotencyKey)) return;
    this.refundKeys.add(input.idempotencyKey);
    this.refunds.push(input);
  }

  /** Simulates the customer paying in PaymentSheet. */
  pay(id: string, amount?: number) {
    const intent = this.intents.get(id)!;
    intent.status = 'succeeded';
    if (amount !== undefined) intent.amount = amount;
    return { ...intent };
  }

  /** Adds an intent directly, for tests that start from a given state. */
  seed(intent: Partial<PaymentIntentState> & { id: string; orderId: string }) {
    this.intents.set(intent.id, {
      status: 'requires_payment_method',
      amount: 2212,
      currency: 'cad',
      clientSecret: `${intent.id}_secret_abc`,
      ...intent,
    });
  }
}

/** Accepts only events signed with "valid". */
export class FakeVerifier implements WebhookVerifier {
  async verify(rawBody: string, signature: string | null): Promise<WebhookEvent> {
    if (signature !== 'valid') throw new Error('Invalid signature');
    return JSON.parse(rawBody) as WebhookEvent;
  }
}

/** Accepts "Bearer <user id>" for the given callers. */
export function fakeAuth(...callers: Caller[]): Authenticate {
  return async (req) => {
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
    const caller = callers.find((c) => c.userId === token);
    if (!caller) throw new AuthError(401, 'not_verified');
    return caller;
  };
}

export function post(body: unknown, caller?: Caller | string, headers: Record<string, string> = {}): Request {
  const token = typeof caller === 'string' ? caller : caller?.userId;
  return new Request('https://example.test/fn', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

export async function read(res: Response) {
  return { status: res.status, body: await res.json() };
}
