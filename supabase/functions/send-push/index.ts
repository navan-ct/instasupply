import { fcmSender, parseServiceAccount } from '../_shared/fcm.ts';
import { serveHandler } from '../_shared/http.ts';
import type { PushSender } from '../_shared/ports.ts';
import { postgresPushStore } from '../_shared/supabase.ts';
import { sendPushHandler } from './handler.ts';

function sender(): PushSender {
  try {
    return fcmSender(parseServiceAccount(Deno.env.get('FCM_SERVICE_ACCOUNT')));
  } catch (error) {
    // Without credentials no notification can be sent; drivers still see deliveries in the live list.
    console.error(`send-push is not configured: ${(error as Error).message}`);
    return { send: async () => 'failed' };
  }
}

// The trigger authenticates with the same shared secret that pg_cron uses for expire-orders.
Deno.serve(
  serveHandler(
    sendPushHandler({
      store: postgresPushStore(),
      sender: sender(),
      secret: Deno.env.get('CRON_SECRET') ?? '',
    }),
  ),
);
