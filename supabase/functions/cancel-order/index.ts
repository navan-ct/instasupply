import { serveHandler } from '../_shared/http.ts';
import { stripeGateway } from '../_shared/stripe.ts';
import { authenticate, postgresDatabase } from '../_shared/supabase.ts';
import { cancelOrderHandler } from './handler.ts';

Deno.serve(serveHandler(cancelOrderHandler({ db: postgresDatabase(), gateway: stripeGateway(), authenticate })));
