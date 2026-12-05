import { serveHandler } from '../_shared/http.ts';
import { stripeGateway, stripeWebhookVerifier } from '../_shared/stripe.ts';
import { postgresDatabase } from '../_shared/supabase.ts';
import { stripeWebhookHandler } from './handler.ts';

Deno.serve(
  serveHandler(
    stripeWebhookHandler({ db: postgresDatabase(), gateway: stripeGateway(), verifier: stripeWebhookVerifier() }),
  ),
);
