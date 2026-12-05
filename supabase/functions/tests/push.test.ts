import { assert, assertEquals } from 'jsr:@std/assert@1';

import { fcmSender } from '../_shared/fcm.ts';
import type { PushDelivery, PushMessage, PushSender, PushStore, SendResult } from '../_shared/ports.ts';
import { buildMessage, sendPushHandler } from '../send-push/handler.ts';
import { post, read } from './fakes.ts';

const SECRET = 'push-secret';
const DRIVER_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const DELIVERY: PushDelivery = {
  id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  order_id: '7f3a2c11-2222-4333-8444-555555555555',
  driver_id: DRIVER_ID,
  status: 'assigned',
  customer_first_name: 'Olivia',
};

class FakePushStore implements PushStore {
  deliveries = new Map<string, PushDelivery>([[DELIVERY.id, { ...DELIVERY }]]);
  tokens = new Map<string, string>([
    ['token-a', DRIVER_ID],
    ['token-b', DRIVER_ID],
    ['token-other', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'],
  ]);
  async getDelivery(id: string) {
    return this.deliveries.get(id) ?? null;
  }
  async getTokens(driverId: string) {
    return [...this.tokens].filter(([, owner]) => owner === driverId).map(([token]) => token);
  }
  async deleteToken(token: string) {
    this.tokens.delete(token);
  }
}

class FakeSender implements PushSender {
  sent: { token: string; message: PushMessage }[] = [];
  results = new Map<string, SendResult>();
  async send(token: string, message: PushMessage) {
    this.sent.push({ token, message });
    return this.results.get(token) ?? 'sent';
  }
}

function setup() {
  const store = new FakePushStore();
  const sender = new FakeSender();
  return { store, sender, handler: sendPushHandler({ store, sender, secret: SECRET }) };
}

const request = (body: unknown, secret = SECRET) => post(body, secret);

Deno.test('send-push refuses requests without the shared secret', async () => {
  const { handler, sender } = setup();
  assertEquals((await read(await handler(request({ delivery_id: DELIVERY.id, event: 'assigned' }, 'wrong')))).status, 401);
  assertEquals((await read(await handler(post({ delivery_id: DELIVERY.id, event: 'assigned' })))).status, 401);
  assertEquals(sender.sent.length, 0);
});

Deno.test('send-push refuses an empty configured secret', async () => {
  const store = new FakePushStore();
  const sender = new FakeSender();
  const handler = sendPushHandler({ store, sender, secret: '' });
  assertEquals((await handler(post({ delivery_id: DELIVERY.id, event: 'assigned' }, ''))).status, 401);
});

Deno.test('send-push rejects unexpected input', async () => {
  const { handler } = setup();
  for (const body of [
    {},
    { delivery_id: 'not-a-uuid', event: 'assigned' },
    { delivery_id: DELIVERY.id, event: 'picked_up' },
    { delivery_id: DELIVERY.id, event: 'assigned', title: 'Injected' },
  ]) {
    assertEquals((await handler(request(body))).status, 400);
  }
});

Deno.test('a new assignment notifies every device of the assigned driver only', async () => {
  const { handler, sender } = setup();
  const res = await read(await handler(request({ delivery_id: DELIVERY.id, event: 'assigned' })));
  assertEquals(res.status, 200);
  assertEquals(res.body.sent, 2);
  assertEquals(sender.sent.map((s) => s.token).sort(), ['token-a', 'token-b']);
  assertEquals(sender.sent[0].message, {
    title: 'New delivery',
    body: 'Order #7F3A2C for Olivia. Tap to view.',
    data: { delivery_id: DELIVERY.id, order_id: DELIVERY.order_id, event: 'assigned' },
  });
});

Deno.test('a cancellation is sent only once the delivery is cancelled', async () => {
  const { handler, sender, store } = setup();
  const early = await read(await handler(request({ delivery_id: DELIVERY.id, event: 'cancelled' })));
  assertEquals(early.body.skipped, 'out_of_date');
  assertEquals(sender.sent.length, 0);

  store.deliveries.get(DELIVERY.id)!.status = 'cancelled';
  await handler(request({ delivery_id: DELIVERY.id, event: 'cancelled' }));
  assertEquals(sender.sent[0].message.title, 'Delivery cancelled');
  assertEquals(sender.sent[0].message.body, "Order #7F3A2C was cancelled. Don't pick it up.");
});

Deno.test('an assignment that was cancelled before the push went out is not announced', async () => {
  const { handler, sender, store } = setup();
  store.deliveries.get(DELIVERY.id)!.status = 'cancelled';
  await handler(request({ delivery_id: DELIVERY.id, event: 'assigned' }));
  assertEquals(sender.sent.length, 0);
});

Deno.test('unknown deliveries are ignored', async () => {
  const { handler, sender } = setup();
  const res = await read(await handler(request({ delivery_id: crypto.randomUUID(), event: 'assigned' })));
  assertEquals(res.status, 200);
  assertEquals(sender.sent.length, 0);
});

Deno.test('tokens that FCM no longer accepts are removed', async () => {
  const { handler, sender, store } = setup();
  sender.results.set('token-a', 'invalid_token');
  sender.results.set('token-b', 'failed');
  const res = await read(await handler(request({ delivery_id: DELIVERY.id, event: 'assigned' })));
  assertEquals(res.body, { sent: 0, removed: 1, devices: 2 });
  assert(!store.tokens.has('token-a'));
  assert(store.tokens.has('token-b'), 'a temporary failure keeps the token');
});

Deno.test('buildMessage uses the order number, not the delivery id', () => {
  assertEquals(buildMessage('assigned', DELIVERY).body.includes('#7F3A2C'), true);
});

// --- FCM HTTP v1 sender ---------------------------------------------------------------------------

async function testAccount() {
  const keys = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  );
  const der = new Uint8Array(await crypto.subtle.exportKey('pkcs8', keys.privateKey));
  const pem = `-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...der))}\n-----END PRIVATE KEY-----\n`;
  return { project_id: 'instasupply-test', client_email: 'push@instasupply-test.iam.gserviceaccount.com', private_key: pem };
}

function fakeGoogle(sendStatus: number, sendBody = '{}') {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init: init ?? {} });
    if (url.includes('oauth2')) return new Response(JSON.stringify({ access_token: 'access-1', expires_in: 3600 }));
    return new Response(sendBody, { status: sendStatus });
  }) as typeof fetch;
  return { calls, fetchImpl };
}

const message = buildMessage('assigned', DELIVERY);

Deno.test('FCM sender signs a token request and sends to the deliveries channel', async () => {
  const google = fakeGoogle(200);
  const sender = fcmSender(await testAccount(), google.fetchImpl);
  assertEquals(await sender.send('device-1', message), 'sent');
  assertEquals(await sender.send('device-2', message), 'sent');

  const tokenCalls = google.calls.filter((c) => c.url.includes('oauth2'));
  assertEquals(tokenCalls.length, 1, 'the access token is reused');
  const assertion = new URLSearchParams(String(tokenCalls[0].init.body)).get('assertion')!;
  assertEquals(assertion.split('.').length, 3);

  const send = google.calls.find((c) => c.url.includes('fcm.googleapis.com'))!;
  assertEquals(send.url, 'https://fcm.googleapis.com/v1/projects/instasupply-test/messages:send');
  assertEquals((send.init.headers as Record<string, string>).Authorization, 'Bearer access-1');
  const body = JSON.parse(String(send.init.body));
  assertEquals(body.message.token, 'device-1');
  assertEquals(body.message.android.notification.channel_id, 'deliveries');
  assertEquals(body.message.data.delivery_id, DELIVERY.id);
});

Deno.test('FCM sender reports unregistered tokens', async () => {
  const google = fakeGoogle(404, '{"error":{"status":"NOT_FOUND","details":[{"errorCode":"UNREGISTERED"}]}}');
  const sender = fcmSender(await testAccount(), google.fetchImpl);
  assertEquals(await sender.send('device-1', message), 'invalid_token');
});

Deno.test('FCM sender keeps tokens on server errors', async () => {
  const google = fakeGoogle(503, '{"error":{"status":"UNAVAILABLE"}}');
  const sender = fcmSender(await testAccount(), google.fetchImpl);
  assertEquals(await sender.send('device-1', message), 'failed');
});
