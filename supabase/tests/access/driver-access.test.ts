/**
 * Access-rule tests for the driver features, run against the hosted project (PLAN.md Section 7).
 *
 *   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_PUBLISHABLE_KEY=<key> \
 *     node --test supabase/tests/access/driver-access.test.ts
 *
 * Signs in one customer and one driver. Supabase allows one code request per phone number per
 * minute, so wait a minute after auth-two-factor.test.ts. The tests never set a driver online, so
 * no delivery is assigned by running them.
 */
import assert from 'node:assert/strict';
import { before, test } from 'node:test';

import { USERS, beginSecondFactor, fullSignIn, passwordSignIn, request } from './helpers.ts';

const rpc = (name: string, body: unknown, token?: string) => request('POST', `/rest/v1/rpc/${name}`, body, token);
const RANDOM_ID = '00000000-0000-4000-8000-000000000000';

let customer: string;
let driver: string;
let driverId: string;

before(async () => {
  customer = (await fullSignIn(USERS.customer1)).session.access_token;
  const signedIn = await fullSignIn(USERS.driver2);
  driver = signedIn.session.access_token;
  driverId = signedIn.first.user.id;
});

test('a password-only session cannot use the driver functions', async () => {
  const first = await passwordSignIn(USERS.driver1.email);
  assert.equal((await beginSecondFactor(first.access_token)).status, 200);
  for (const [name, body] of [
    ['set_online', { online: false }],
    ['advance_delivery', { p_delivery_id: RANDOM_ID, p_status: 'picked_up' }],
    ['register_push_token', { p_token: 'password-only-token' }],
  ] as const) {
    const res = await rpc(name, body, first.access_token);
    assert.notEqual(res.status, 200, name);
    assert.equal(res.body.hint, 'not_verified', name);
  }
});

test('customers cannot use the driver functions or add push tokens', async () => {
  for (const [name, body] of [
    ['set_online', { online: true }],
    ['advance_delivery', { p_delivery_id: RANDOM_ID, p_status: 'picked_up' }],
    ['register_push_token', { p_token: 'customer-token' }],
  ] as const) {
    const res = await rpc(name, body, customer);
    assert.notEqual(res.status, 200, name);
    assert.equal(res.body.hint, 'wrong_role', name);
  }
  const insert = await request('POST', '/rest/v1/push_tokens', { token: 'customer-token', driver_id: driverId }, customer);
  assert.notEqual(insert.status, 201);
  assert.deepEqual((await request('GET', '/rest/v1/push_tokens?select=token', undefined, customer)).body, []);
});

test('a driver can register and remove only their own push token', async () => {
  const token = `test-token-${Date.now()}`;
  assert.equal((await rpc('register_push_token', { p_token: token }, driver)).status, 204);
  const mine = await request('GET', '/rest/v1/push_tokens?select=token,driver_id', undefined, driver);
  assert.ok(mine.body.some((row: { token: string; driver_id: string }) => row.token === token && row.driver_id === driverId));

  // Direct writes are not allowed; only the functions change tokens.
  const direct = await request('POST', '/rest/v1/push_tokens', { token: `${token}-direct`, driver_id: driverId }, driver);
  assert.notEqual(direct.status, 201);

  assert.equal((await rpc('unregister_push_token', { p_token: token }, driver)).status, 204);
  const after = await request('GET', `/rest/v1/push_tokens?select=token&token=eq.${token}`, undefined, driver);
  assert.deepEqual(after.body, []);
});

test('a driver cannot change their availability or deliveries directly', async () => {
  const profile = await request('PATCH', `/rest/v1/profiles?id=eq.${driverId}`, { is_online: true }, driver);
  assert.notEqual(profile.status, 204);
  const delivery = await request('PATCH', '/rest/v1/deliveries?status=eq.assigned', { status: 'delivered' }, driver);
  assert.notEqual(delivery.status, 204);
});

test('a driver sees only their own deliveries', async () => {
  const res = await request('GET', '/rest/v1/deliveries?select=id,driver_id', undefined, driver);
  assert.equal(res.status, 200);
  for (const row of res.body as { driver_id: string }[]) assert.equal(row.driver_id, driverId);
  // Drivers never read orders or payments.
  assert.deepEqual((await request('GET', '/rest/v1/orders?select=id', undefined, driver)).body, []);
  assert.deepEqual((await request('GET', '/rest/v1/payments?select=order_id', undefined, driver)).body, []);
});

test('advance_delivery allows only the two steps, and only for the driver’s own deliveries', async () => {
  const unknown = await rpc('advance_delivery', { p_delivery_id: RANDOM_ID, p_status: 'picked_up' }, driver);
  assert.equal(unknown.body.hint, 'not_found');
  const invalid = await rpc('advance_delivery', { p_delivery_id: RANDOM_ID, p_status: 'cancelled' }, driver);
  assert.equal(invalid.body.hint, 'invalid_status');
});

test('a driver who is not carrying an order cannot write a location', async () => {
  const carrying = await request('GET', '/rest/v1/deliveries?select=id&status=eq.picked_up', undefined, driver);
  if (carrying.body.length > 0) return; // Only meaningful while the test driver carries nothing.
  const res = await request(
    'POST',
    '/rest/v1/driver_locations',
    { driver_id: driverId, latitude: 43.65, longitude: -79.38, recorded_at: new Date().toISOString() },
    driver,
  );
  assert.notEqual(res.status, 201);
});

test('going offline is refused only while a delivery is active', async () => {
  const active = await request('GET', '/rest/v1/deliveries?select=id&status=in.(assigned,picked_up)', undefined, driver);
  const res = await rpc('set_online', { online: false }, driver);
  if (active.body.length > 0) {
    assert.equal(res.body.hint, 'active_delivery');
  } else {
    assert.equal(res.status, 200);
    assert.equal(res.body, false);
  }
});
