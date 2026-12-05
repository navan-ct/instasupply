import { serveHandler } from '../_shared/http.ts';
import { stripeGateway } from '../_shared/stripe.ts';
import { postgresDatabase } from '../_shared/supabase.ts';
import { expireOrdersHandler } from './handler.ts';

Deno.serve(
  serveHandler(
    expireOrdersHandler({
      db: postgresDatabase(),
      gateway: stripeGateway(),
      cronSecret: Deno.env.get('CRON_SECRET') ?? '',
    }),
  ),
);
