/**
 * Access-rule tests for two-step sign-in, run against the hosted project (PLAN.md Section 7).
 *
 *   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_PUBLISHABLE_KEY=<key> \
 *     node --test supabase/tests/access/auth-two-factor.test.ts
 *
 * Needs the seeded test users (supabase/scripts/seed-users.ts and test-users.ts). Supabase allows one code request per
 * phone number per minute, so wait a minute between runs.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { TEST_USERS } from '../../scripts/test-users.ts';

const url = process.env.SUPABASE_URL?.replace(/\/$/, '');
const apikey = process.env.SUPABASE_PUBLISHABLE_KEY;
if (!url || !apikey) throw new Error('Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY.');

const USERS = {
  customer1: TEST_USERS.olivia,
  customer2: TEST_USERS.daniel,
  driver1: TEST_USERS.marcus,
  driver2: TEST_USERS.aisha,
} as const;
const passwordFor = (email: string) => Object.values(TEST_USERS).find((u) => u.email === email)!.password;

// The codes the hosted project accepts come from config.jsonc, so check they match test-users.ts.
const config = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../config.jsonc'), 'utf8');
const codeFor = (phone: string) => {
  const match = new RegExp(`"${phone.replace('+', '')}":\\s*"(\\d{6})"`).exec(config);
  if (!match) throw new Error(`No test code for ${phone}`);
  const user = Object.values(TEST_USERS).find((u) => u.phone === phone);
  if (user && user.code !== match[1]) throw new Error(`The code for ${phone} differs from test-users.ts`);
  return match[1];
};

type Json = Record<string, any>;

async function request(method: string, path: string, body?: unknown, token?: string) {
  const response = await fetch(`${url}${path}`, {
    method,
    headers: {
      apikey: apikey!,
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: (text ? JSON.parse(text) : null) as Json };
}

const claims = (token: string): Json =>
  JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));

const passwordSignIn = async (email: string) => {
  const res = await request('POST', '/auth/v1/token?grant_type=password', { email, password: passwordFor(email) });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body as { access_token: string; refresh_token: string; user: Json };
};

const sendCode = (phone: string) => request('POST', '/auth/v1/otp', { phone, create_user: false });
const verifyCode = (phone: string, token: string) => request('POST', '/auth/v1/verify', { type: 'sms', phone, token });
const readProfiles = (token: string) => request('GET', '/rest/v1/profiles?select=id,role,first_name', undefined, token);
const beginSecondFactor = (token: string) => request('POST', '/rest/v1/rpc/begin_second_factor', {}, token);

/** Both steps, as the app does them. Returns the verified session. */
async function fullSignIn(user: (typeof USERS)[keyof typeof USERS]) {
  const first = await passwordSignIn(user.email);
  assert.equal((await beginSecondFactor(first.access_token)).status, 200);
  assert.equal((await sendCode(user.phone)).status, 200);
  const verified = await verifyCode(user.phone, codeFor(user.phone));
  assert.equal(verified.status, 200, JSON.stringify(verified.body));
  return { first, session: verified.body as { access_token: string; refresh_token: string } };
}

test('a password-only session is not verified and reads no data', async () => {
  const first = await passwordSignIn(USERS.driver2.email);
  assert.equal(claims(first.access_token).two_factor, undefined);
  const profiles = await readProfiles(first.access_token);
  assert.equal(profiles.status, 200);
  assert.deepEqual(profiles.body, []);
});

test('both steps give a verified session that reads only its own profile', async () => {
  const { first, session } = await fullSignIn(USERS.customer1);
  const c = claims(session.access_token);
  assert.equal(c.two_factor, true);
  assert.equal(c.user_role, 'customer');

  const profiles = await readProfiles(session.access_token);
  assert.equal(profiles.status, 200);
  assert.equal(profiles.body.length, 1);
  assert.equal(profiles.body[0].id, c.sub);

  // The password-only session stays unverified after the second step.
  assert.deepEqual((await readProfiles(first.access_token)).body, []);

  // A refreshed token keeps the claims.
  const refreshed = await request('POST', '/auth/v1/token?grant_type=refresh_token', {
    refresh_token: session.refresh_token,
  });
  assert.equal(refreshed.status, 200, JSON.stringify(refreshed.body));
  assert.equal(claims(refreshed.body.access_token).two_factor, true);
  assert.equal(claims(refreshed.body.access_token).user_role, 'customer');

  // After sign-out, the token that is still unexpired reads nothing.
  const logout = await request('POST', '/auth/v1/logout?scope=local', {}, refreshed.body.access_token);
  assert.equal(logout.status, 204);
  assert.deepEqual((await readProfiles(refreshed.body.access_token)).body, []);
});

test('a phone code without a password step is not verified', async () => {
  // driver1 has no open challenge: only the phone code is used.
  assert.equal((await sendCode(USERS.driver1.phone)).status, 200);
  const verified = await verifyCode(USERS.driver1.phone, codeFor(USERS.driver1.phone));
  assert.equal(verified.status, 200, JSON.stringify(verified.body));
  assert.equal(claims(verified.body.access_token).two_factor, undefined);
  assert.deepEqual((await readProfiles(verified.body.access_token)).body, []);
});

test('a wrong code is refused, and a second code request within a minute is limited', async () => {
  const first = await passwordSignIn(USERS.customer2.email);
  assert.equal((await beginSecondFactor(first.access_token)).status, 200);
  assert.equal((await sendCode(USERS.customer2.phone)).status, 200);

  const wrong = await verifyCode(USERS.customer2.phone, codeFor(USERS.customer2.phone) === '000000' ? '111111' : '000000');
  assert.equal(wrong.status, 403);
  assert.equal(wrong.body.error_code, 'otp_expired');

  const again = await sendCode(USERS.customer2.phone);
  assert.equal(again.status, 429);
  assert.equal(again.body.error_code, 'over_sms_send_rate_limit');
  assert.match(again.body.msg, /after \d+ seconds?/);
});

test('begin_second_factor needs a signed-in user', async () => {
  const anonymous = await request('POST', '/rest/v1/rpc/begin_second_factor', {});
  assert.notEqual(anonymous.status, 200);
});

test('the token hook and the private schema cannot be reached through the API', async () => {
  const first = await passwordSignIn(USERS.driver2.email);
  const hook = await request(
    'POST',
    '/rest/v1/rpc/custom_access_token_hook',
    { event: { user_id: first.user.id, claims: {}, authentication_method: 'otp' } },
    first.access_token,
  );
  assert.notEqual(hook.status, 200);

  const email = await request('POST', '/rest/v1/rpc/send_email_hook', { event: {} }, first.access_token);
  assert.notEqual(email.status, 200);
});

test('sign-up is disabled', async () => {
  const signUp = await request('POST', '/auth/v1/signup', { email: 'new-user@example.com', password: 'Aa1aaaaaaaaaaa' });
  assert.notEqual(signUp.status, 200);
});
