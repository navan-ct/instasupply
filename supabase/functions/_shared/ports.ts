/**
 * What the Edge Function handlers need from the outside world. The real implementations talk to
 * Postgres and Stripe; the unit tests replace them with in-memory fakes (PLAN.md Section 7).
 */
import type { Product, Store } from './pricing.ts';

export type Role = 'customer' | 'driver';
export type Caller = { userId: string; role: Role; firstName: string };

export type OrderStatus = 'pending_payment' | 'paid' | 'cancelled' | 'expired';
export type RefundStatus = 'none' | 'pending' | 'succeeded' | 'failed';

export type PaymentIntentState = {
  id: string;
  status: string;
  amount: number;
  currency: string;
  /** The order id stored in the PaymentIntent's metadata. */
  orderId: string | null;
  clientSecret: string | null;
};

export type OrderRecord = {
  id: string;
  customer_id: string;
  status: OrderStatus;
  item_count: number;
  items_subtotal_cents: number;
  delivery_distance_km: number;
  delivery_fee_cents: number;
  total_cents: number;
  payment_due_at: string;
  payment: {
    stripe_payment_intent_id: string;
    status: string;
    refund_status: RefundStatus;
    amount_cents: number;
  };
};

export type NewOrder = {
  orderId: string;
  customerId: string;
  items: { product_id: string; product_name: string; unit_price_cents: number; quantity: number }[];
  itemsSubtotalCents: number;
  distanceKm: number;
  deliveryFeeCents: number;
  totalCents: number;
  dropoff: { latitude: number; longitude: number };
  note: string;
  paymentIntentId: string;
};

export type ApplyOutcome =
  | 'duplicate'
  | 'unknown'
  | 'confirmed'
  | 'already_paid'
  | 'mismatch'
  | 'refund_required'
  | 'recorded';

export type CancelOutcome = {
  outcome: 'not_found' | 'already_cancelled' | 'not_cancellable' | 'picked_up' | 'cancelled' | 'refund_required';
  paymentIntentId: string | null;
  refundAmountCents: number | null;
  driverFirstName: string | null;
};

export interface Database {
  getStore(): Promise<Store>;
  getProducts(ids: string[]): Promise<Product[]>;
  getOrder(orderId: string): Promise<OrderRecord | null>;
  countUnpaidOrders(customerId: string): Promise<number>;
  createOrderRecord(order: NewOrder): Promise<'created' | 'exists' | 'conflict' | 'too_many_unpaid'>;
  applyPaymentIntent(
    event: { id: string; type: string } | null,
    intent: PaymentIntentState,
    paymentFailed?: boolean,
  ): Promise<ApplyOutcome>;
  applyRefund(
    event: { id: string; type: string } | null,
    paymentIntentId: string,
    status: 'succeeded' | 'failed',
  ): Promise<'duplicate' | 'unknown' | 'recorded'>;
  cancelOrder(orderId: string, customerId: string): Promise<CancelOutcome>;
  markRefundFailed(paymentIntentId: string): Promise<void>;
  expireDueOrders(): Promise<{ orderId: string; paymentIntentId: string }[]>;
}

/** A Stripe request that failed. `retryable` is false when Stripe refused the request itself. */
export class GatewayError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
    readonly code?: string,
  ) {
    super(message);
  }
}

export interface PaymentGateway {
  createPaymentIntent(input: {
    orderId: string;
    customerId: string;
    amountCents: number;
    idempotencyKey: string;
  }): Promise<PaymentIntentState>;
  retrievePaymentIntent(id: string): Promise<PaymentIntentState>;
  cancelPaymentIntent(id: string): Promise<PaymentIntentState>;
  refund(input: { paymentIntentId: string; amountCents?: number; idempotencyKey: string }): Promise<void>;
}

export type WebhookEvent = { id: string; type: string; object: Record<string, unknown> };

export interface WebhookVerifier {
  /** Throws when the signature is missing or invalid. */
  verify(rawBody: string, signature: string | null): Promise<WebhookEvent>;
}

/** Thrown by `authenticate` when the request has no verified session. */
export class AuthError extends Error {
  constructor(readonly status: 401 | 403, readonly code: 'not_verified' | 'wrong_role') {
    super(code);
  }
}

export type Authenticate = (req: Request) => Promise<Caller>;

/** Push notifications to drivers (PLAN.md Section 5.3). */
export type PushEvent = 'assigned' | 'cancelled';

export type PushDelivery = {
  id: string;
  order_id: string;
  driver_id: string | null;
  status: 'unassigned' | 'assigned' | 'picked_up' | 'delivered' | 'cancelled';
  customer_first_name: string;
};

export type PushMessage = {
  title: string;
  body: string;
  /** Read by the app when the notification is tapped or arrives while it is open. */
  data: { delivery_id: string; order_id: string; event: PushEvent };
};

export type SendResult = 'sent' | 'invalid_token' | 'failed';

export interface PushStore {
  getDelivery(deliveryId: string): Promise<PushDelivery | null>;
  getTokens(driverId: string): Promise<string[]>;
  deleteToken(token: string): Promise<void>;
}

export interface PushSender {
  send(token: string, message: PushMessage): Promise<SendResult>;
}
