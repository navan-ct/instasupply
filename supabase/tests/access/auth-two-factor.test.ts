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
import { test } from 'node:test';

import {
  USERS,
  beginSecondFactor,
  claims,
  codeFor,
  fullSignIn,
  passwordSignIn,
  readProfiles,
  request,
  sendCode,
  verifyCode,
} from './helpers.ts';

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
