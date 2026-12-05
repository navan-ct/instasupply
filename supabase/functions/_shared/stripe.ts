import Stripe from 'npm:stripe@18.5.0';

import { GatewayError, type PaymentGateway, type PaymentIntentState, type WebhookVerifier } from './ports.ts';

/** The functions refuse to run with a live key (PLAN.md Section 4.3). */
function testModeKey(): string {
  const key = Deno.env.get('STRIPE_SECRET_KEY') ?? '';
  if (!key.startsWith('sk_test_')) {
    throw new Error('STRIPE_SECRET_KEY must be a test-mode key (sk_test_...).');
  }
  return key;
}

let client: Stripe | null = null;
function stripe(): Stripe {
  client ??= new Stripe(testModeKey(), { httpClient: Stripe.createFetchHttpClient(), maxNetworkRetries: 2 });
  return client;
}

function toState(pi: Stripe.PaymentIntent): PaymentIntentState {
  return {
    id: pi.id,
    status: pi.status,
    amount: pi.amount,
    currency: pi.currency,
    orderId: pi.metadata?.order_id ?? null,
    clientSecret: pi.client_secret,
  };
}

function wrap(error: unknown): GatewayError {
  if (error instanceof Stripe.errors.StripeError) {
    const retryable = !(error instanceof Stripe.errors.StripeInvalidRequestError || error instanceof Stripe.errors.StripeCardError);
    return new GatewayError(error.message, retryable, error.code);
  }
  return new GatewayError(String(error), true);
}

export function stripeGateway(): PaymentGateway {
  return {
    async createPaymentIntent({ orderId, customerId, amountCents, idempotencyKey }) {
      try {
        const pi = await stripe().paymentIntents.create(
          {
            amount: amountCents,
            currency: 'cad',
            payment_method_types: ['card'],
            capture_method: 'automatic',
            metadata: { order_id: orderId, customer_id: customerId },
            description: `InstaSupply order ${orderId.slice(0, 6).toUpperCase()}`,
          },
          { idempotencyKey },
        );
        return toState(pi);
      } catch (error) {
        throw wrap(error);
      }
    },

    async retrievePaymentIntent(id) {
      try {
        return toState(await stripe().paymentIntents.retrieve(id));
      } catch (error) {
        throw wrap(error);
      }
    },

    async cancelPaymentIntent(id) {
      try {
        return toState(await stripe().paymentIntents.cancel(id));
      } catch (error) {
        throw wrap(error);
      }
    },

    async refund({ paymentIntentId, amountCents, idempotencyKey }) {
      try {
        await stripe().refunds.create(
          { payment_intent: paymentIntentId, ...(amountCents ? { amount: amountCents } : {}) },
          { idempotencyKey },
        );
      } catch (error) {
        throw wrap(error);
      }
    },
  };
}

/** Checks Stripe's signature. It is the only access control on the webhook (PLAN.md Section 4.3). */
export function stripeWebhookVerifier(): WebhookVerifier {
  const secret = Deno.env.get('STRIPE_WEBHOOK_SECRET') ?? '';
  const crypto = Stripe.createSubtleCryptoProvider();
  return {
    async verify(rawBody, signature) {
      if (!secret) throw new Error('STRIPE_WEBHOOK_SECRET is not set.');
      if (!signature) throw new Error('Missing Stripe-Signature header.');
      testModeKey();
      const event = await stripe().webhooks.constructEventAsync(rawBody, signature, secret, undefined, crypto);
      if (event.livemode) throw new Error('Live-mode events are refused.');
      return { id: event.id, type: event.type, object: event.data.object as unknown as Record<string, unknown> };
    },
  };
}
