/**
 * The test accounts shared with reviewers: 2 customers and 2 drivers (PLAN.md Section 8, assumption 1).
 *
 * The phone numbers use the 555-01xx range, which is reserved for fiction, so no real phone gets a
 * message. Each number must be listed with its code under auth.sms.test_otp in supabase/config.jsonc.
 */
export type Role = 'customer' | 'driver';

export type TestUser = {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  role: Role;
  /** E.164 form. */
  phone: string;
  /** The fixed sign-in code for this phone number. */
  code: string;
};

export const TEST_USERS = {
  olivia: {
    email: 'olivia@example.com',
    password: 'Password-2026',
    firstName: 'Olivia',
    lastName: 'Chen',
    role: 'customer',
    phone: '+14165550101',
    code: '123456',
  },
  daniel: {
    email: 'daniel@example.com',
    password: 'Password-2026',
    firstName: 'Daniel',
    lastName: 'Okafor',
    role: 'customer',
    phone: '+14165550102',
    code: '123456',
  },
  marcus: {
    email: 'marcus@example.com',
    password: 'Password-2026',
    firstName: 'Marcus',
    lastName: 'Reid',
    role: 'driver',
    phone: '+14165550103',
    code: '123456',
  },
  aisha: {
    email: 'aisha@example.com',
    password: 'Password-2026',
    firstName: 'Aisha',
    lastName: 'Khan',
    role: 'driver',
    phone: '+14165550104',
    code: '123456',
  },
} as const satisfies Record<string, TestUser>;
