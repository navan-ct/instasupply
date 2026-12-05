/**
 * Creates or updates the test accounts listed in test-users.ts (PLAN.md Section 8, assumption 1).
 *
 * Usage (Node 22.6 or later runs TypeScript directly):
 *   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SECRET_KEY=<secret or service_role key> \
 *     node supabase/scripts/seed-users.ts
 *
 * Running it again resets each account's password, phone number and name.
 */
import { TEST_USERS } from './test-users.ts';

const url = process.env.SUPABASE_URL?.replace(/\/$/, '');
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error('Set SUPABASE_URL and SUPABASE_SECRET_KEY.');
  process.exit(1);
}

const headers: Record<string, string> = { apikey: key, 'Content-Type': 'application/json' };
// A legacy service_role key is a JWT and also goes in the Authorization header.
if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;

async function call<T>(method: string, path: string, body?: unknown, extraHeaders: Record<string, string> = {}): Promise<T> {
  const response = await fetch(`${url}${path}`, {
    method,
    headers: { ...headers, ...extraHeaders },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${method} ${path} failed (${response.status}): ${text}`);
  return (text ? JSON.parse(text) : undefined) as T;
}

type AdminUser = { id: string; email?: string };
const { users: existing } = await call<{ users: AdminUser[] }>('GET', '/auth/v1/admin/users?page=1&per_page=1000');

for (const user of Object.values(TEST_USERS)) {
  const attributes = {
    email: user.email,
    password: user.password,
    phone: user.phone.replace(/^\+/, ''),
    email_confirm: true,
    phone_confirm: true,
  };
  const found = existing.find((u) => u.email?.toLowerCase() === user.email);
  const saved = found
    ? await call<AdminUser>('PUT', `/auth/v1/admin/users/${found.id}`, attributes)
    : await call<AdminUser>('POST', '/auth/v1/admin/users', attributes);

  await call('POST', '/rest/v1/profiles?on_conflict=id', {
    id: saved.id,
    role: user.role,
    first_name: user.firstName,
    last_name: user.lastName,
    phone: user.phone,
  }, { Prefer: 'resolution=merge-duplicates,return=minimal' });

  console.log(`${found ? 'Updated' : 'Created'} ${user.role.padEnd(8)} ${user.email}`);
}

console.log('\nSign-in details are in supabase/scripts/test-users.ts.');
