import { serveHandler } from '../_shared/http.ts';
import { stripeGateway } from '../_shared/stripe.ts';
import { authenticate, postgresDatabase } from '../_shared/supabase.ts';
import { syncPaymentHandler } from './handler.ts';

Deno.serve(serveHandler(syncPaymentHandler({ db: postgresDatabase(), gateway: stripeGateway(), authenticate })));
