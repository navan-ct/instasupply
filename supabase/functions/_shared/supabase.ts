import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0';

import type { Product, Store } from './pricing.ts';
import {
  AuthError,
  type ApplyOutcome,
  type Authenticate,
  type CancelOutcome,
  type Database,
  type NewOrder,
  type OrderRecord,
  type PushDelivery,
  type PushStore,
} from './ports.ts';

const url = Deno.env.get('SUPABASE_URL')!;

/** Reads a key from the new JSON key lists, falling back to the legacy single keys. */
function key(listName: string, legacyName: string): string {
  const list = Deno.env.get(listName);
  if (list) {
    try {
      const parsed = JSON.parse(list) as Record<string, string>;
      const value = parsed.default ?? Object.values(parsed)[0];
      if (value) return value;
    } catch {
      // Fall back to the legacy key.
    }
  }
  const legacy = Deno.env.get(legacyName);
  if (!legacy) throw new Error(`Missing ${listName} or ${legacyName}`);
  return legacy;
}

const clientOptions = { auth: { persistSession: false, autoRefreshToken: false } };

/** Service-role client. Used only inside Edge Functions, never sent to the app. */
export function serviceClient(): SupabaseClient {
  return createClient(url, key('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'), clientOptions);
}

/**
 * Identifies the caller with the same rule as RLS: the token must carry `two_factor` and its
 * session must still be recorded as verified (PLAN.md Section 2.3). PostgREST checks the token's
 * signature.
 */
export const authenticate: Authenticate = async (req) => {
  const header = req.headers.get('Authorization') ?? '';
  if (!/^Bearer\s+\S+$/.test(header)) throw new AuthError(401, 'not_verified');
  const client = createClient(url, key('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY'), {
    ...clientOptions,
    global: { headers: { Authorization: header } },
  });
  const { data, error } = await client.rpc('current_verified_user').maybeSingle<{
    user_id: string;
    role: 'customer' | 'driver';
    first_name: string;
  }>();
  if (error || !data) {
    // A rejected token, an unverified session or a missing profile.
    if (error && !['P0001', 'PGRST301', 'PGRST302', '42501'].includes(error.code ?? '') && !/JWT/i.test(error.message)) {
      throw new Error(`current_verified_user failed: ${error.message}`);
    }
    throw new AuthError(401, 'not_verified');
  }
  return { userId: data.user_id, role: data.role, firstName: data.first_name };
};

function must<T>(result: { data: T | null; error: { message: string } | null }, what: string): T {
  if (result.error) throw new Error(`${what}: ${result.error.message}`);
  return result.data as T;
}

export function postgresDatabase(db: SupabaseClient = serviceClient()): Database {
  return {
    async getStore() {
      const row = must(
        await db
          .from('store')
          .select('latitude, longitude, base_fee_cents, fee_per_km_cents, max_distance_km')
          .eq('id', 1)
          .single(),
        'getStore',
      ) as Store;
      return { ...row, max_distance_km: Number(row.max_distance_km) };
    },

    async getProducts(ids) {
      if (ids.length === 0) return [];
      return must(
        await db.from('products').select('id, name, price_cents, is_available').in('id', ids),
        'getProducts',
      ) as Product[];
    },

    async getOrder(orderId) {
      const row = must(
        await db
          .from('orders')
          .select(
            'id, customer_id, status, item_count, items_subtotal_cents, delivery_distance_km, delivery_fee_cents, total_cents, payment_due_at, payment:payments(stripe_payment_intent_id, status, refund_status, amount_cents)',
          )
          .eq('id', orderId)
          .maybeSingle(),
        'getOrder',
      ) as (Omit<OrderRecord, 'payment'> & { payment: OrderRecord['payment'] | OrderRecord['payment'][] }) | null;
      if (!row) return null;
      const payment = Array.isArray(row.payment) ? row.payment[0] : row.payment;
      return { ...row, delivery_distance_km: Number(row.delivery_distance_km), payment };
    },

    async countUnpaidOrders(customerId) {
      const rows = must(
        await db
          .from('orders')
          .select('id, payments!inner(status)')
          .eq('customer_id', customerId)
          .eq('status', 'pending_payment')
          .gt('payment_due_at', new Date().toISOString())
          .neq('payments.status', 'succeeded'),
        'countUnpaidOrders',
      ) as unknown[];
      return rows.length;
    },

    async createOrderRecord(order: NewOrder) {
      return must(
        await db.rpc('create_order_record', {
          p_order_id: order.orderId,
          p_customer_id: order.customerId,
          p_items: order.items,
          p_items_subtotal_cents: order.itemsSubtotalCents,
          p_distance_km: order.distanceKm,
          p_delivery_fee_cents: order.deliveryFeeCents,
          p_total_cents: order.totalCents,
          p_dropoff_latitude: order.dropoff.latitude,
          p_dropoff_longitude: order.dropoff.longitude,
          p_dropoff_note: order.note,
          p_payment_intent_id: order.paymentIntentId,
        }),
        'createOrderRecord',
      ) as 'created' | 'exists' | 'conflict' | 'too_many_unpaid';
    },

    async applyPaymentIntent(event, intent, paymentFailed = false) {
      return must(
        await db.rpc('apply_payment_intent', {
          p_event_id: event?.id ?? null,
          p_event_type: event?.type ?? null,
          p_payment_intent_id: intent.id,
          p_status: intent.status,
          p_amount_cents: intent.amount,
          p_currency: intent.currency,
          p_metadata_order_id: intent.orderId,
          p_payment_failed: paymentFailed,
        }),
        'applyPaymentIntent',
      ) as ApplyOutcome;
    },

    async applyRefund(event, paymentIntentId, status) {
      return must(
        await db.rpc('apply_refund', {
          p_event_id: event?.id ?? null,
          p_event_type: event?.type ?? null,
          p_payment_intent_id: paymentIntentId,
          p_refund_status: status,
        }),
        'applyRefund',
      ) as 'duplicate' | 'unknown' | 'recorded';
    },

    async cancelOrder(orderId, customerId) {
      const rows = must(
        await db.rpc('cancel_order', { p_order_id: orderId, p_customer_id: customerId }),
        'cancelOrder',
      ) as { outcome: CancelOutcome['outcome']; payment_intent_id: string | null; refund_amount_cents: number | null; driver_first_name: string | null }[];
      const row = rows[0];
      return {
        outcome: row.outcome,
        paymentIntentId: row.payment_intent_id,
        refundAmountCents: row.refund_amount_cents,
        driverFirstName: row.driver_first_name,
      };
    },

    async markRefundFailed(paymentIntentId) {
      must(await db.rpc('mark_refund_failed', { p_payment_intent_id: paymentIntentId }), 'markRefundFailed');
    },

    async expireDueOrders() {
      const rows = must(await db.rpc('expire_due_orders'), 'expireDueOrders') as {
        order_id: string;
        payment_intent_id: string;
      }[];
      return rows.map((r) => ({ orderId: r.order_id, paymentIntentId: r.payment_intent_id }));
    },
  };
}

/** Reads deliveries and push tokens for send-push, with the service role. */
export function postgresPushStore(db: SupabaseClient = serviceClient()): PushStore {
  return {
    async getDelivery(deliveryId) {
      return must(
        await db
          .from('deliveries')
          .select('id, order_id, driver_id, status, customer_first_name')
          .eq('id', deliveryId)
          .maybeSingle(),
        'getDelivery',
      ) as PushDelivery | null;
    },
    async getTokens(driverId) {
      const rows = must(await db.from('push_tokens').select('token').eq('driver_id', driverId), 'getTokens') as {
        token: string;
      }[];
      return rows.map((r) => r.token);
    },
    async deleteToken(token) {
      must(await db.from('push_tokens').delete().eq('token', token), 'deleteToken');
    },
  };
}
