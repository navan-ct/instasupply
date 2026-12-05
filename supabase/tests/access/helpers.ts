/**
 * Shared helpers for the access-rule tests, which run against the hosted project (PLAN.md Section 7).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { TEST_USERS } from '../../scripts/test-users.ts';

export const url = process.env.SUPABASE_URL?.replace(/\/$/, '');
export const apikey = process.env.SUPABASE_PUBLISHABLE_KEY;
if (!url || !apikey) throw new Error('Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY.');

export const USERS = {
  customer1: TEST_USERS.olivia,
  customer2: TEST_USERS.daniel,
  driver1: TEST_USERS.marcus,
  driver2: TEST_USERS.aisha,
} as const;
const passwordFor = (email: string) => Object.values(TEST_USERS).find((u) => u.email === email)!.password;

// The codes the hosted project accepts come from config.jsonc, so check they match test-users.ts.
const config = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../config.jsonc'), 'utf8');
export const codeFor = (phone: string) => {
  const match = new RegExp(`"${phone.replace('+', '')}":\\s*"(\\d{6})"`).exec(config);
  if (!match) throw new Error(`No test code for ${phone}`);
  const user = Object.values(TEST_USERS).find((u) => u.phone === phone);
  if (user && user.code !== match[1]) throw new Error(`The code for ${phone} differs from test-users.ts`);
  return match[1];
};

export type Json = Record<string, any>;

export async function request(method: string, path: string, body?: unknown, token?: string) {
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

export const claims = (token: string): Json =>
  JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));

export const passwordSignIn = async (email: string) => {
  const res = await request('POST', '/auth/v1/token?grant_type=password', { email, password: passwordFor(email) });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body as { access_token: string; refresh_token: string; user: Json };
};

export const sendCode = (phone: string) => request('POST', '/auth/v1/otp', { phone, create_user: false });
export const verifyCode = (phone: string, token: string) => request('POST', '/auth/v1/verify', { type: 'sms', phone, token });
export const readProfiles = (token: string) => request('GET', '/rest/v1/profiles?select=id,role,first_name', undefined, token);
export const beginSecondFactor = (token: string) => request('POST', '/rest/v1/rpc/begin_second_factor', {}, token);

/** Both steps, as the app does them. Returns the verified session. */
export async function fullSignIn(user: (typeof USERS)[keyof typeof USERS]) {
  const first = await passwordSignIn(user.email);
  assert.equal((await beginSecondFactor(first.access_token)).status, 200);
  assert.equal((await sendCode(user.phone)).status, 200);
  const verified = await verifyCode(user.phone, codeFor(user.phone));
  assert.equal(verified.status, 200, JSON.stringify(verified.body));
  return { first, session: verified.body as { access_token: string; refresh_token: string } };
}

