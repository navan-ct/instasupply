/**
 * Creates or updates the test accounts: 2 customers and 2 drivers (PLAN.md Section 8, assumption 1).
 *
 * Usage (Node 22.6 or later runs TypeScript directly):
 *   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SECRET_KEY=<secret or service_role key> \
 *     node supabase/scripts/seed-users.ts
 *
 * Passwords are generated on the first run and kept in supabase/scripts/test-users.local.json
 * (git-ignored), so later runs keep the same logins. Each phone number must be listed with its
 * fixed code under auth.sms.test_otp in supabase/config.jsonc.
 */
import { randomInt } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

type Role = 'customer' | 'driver';
type TestUser = { email: string; firstName: string; lastName: string; role: Role; phone: string };

const USERS: TestUser[] = [
  { email: 'customer1@instasupply.test', firstName: 'Priya', lastName: 'Nair', role: 'customer', phone: '+15550100001' },
  { email: 'customer2@instasupply.test', firstName: 'Alex', lastName: 'Martin', role: 'customer', phone: '+15550100002' },
  { email: 'driver1@instasupply.test', firstName: 'Sam', lastName: 'Carter', role: 'driver', phone: '+15550100003' },
  { email: 'driver2@instasupply.test', firstName: 'Jordan', lastName: 'Lee', role: 'driver', phone: '+15550100004' },
];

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

/** 16 characters with lower case, upper case and digits, without look-alike characters. */
function generatePassword(): string {
  const sets = ['abcdefghijkmnpqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789'];
  const all = sets.join('');
  const chars = sets.map((set) => set[randomInt(set.length)]);
  while (chars.length < 16) chars.push(all[randomInt(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

const here = dirname(fileURLToPath(import.meta.url));
const passwordsFile = join(here, 'test-users.local.json');
const passwords: Record<string, string> = existsSync(passwordsFile)
  ? JSON.parse(readFileSync(passwordsFile, 'utf8'))
  : {};
for (const user of USERS) passwords[user.email] ??= generatePassword();
writeFileSync(passwordsFile, `${JSON.stringify(passwords, null, 2)}\n`, { mode: 0o600 });

type AdminUser = { id: string; email?: string };
const { users: existing } = await call<{ users: AdminUser[] }>('GET', '/auth/v1/admin/users?page=1&per_page=1000');

for (const user of USERS) {
  const attributes = {
    email: user.email,
    password: passwords[user.email],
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

console.log(`\nPasswords are in ${passwordsFile}. Phone codes are in supabase/config.jsonc (auth.sms.test_otp).`);
