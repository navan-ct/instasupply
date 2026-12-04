/**
 * Reads the claims of a Supabase access token. The app only uses them to decide which screens to
 * show. The server checks the signature and enforces every rule itself.
 */
export type AccessTokenClaims = {
  sub?: string;
  session_id?: string;
  exp?: number;
  two_factor?: boolean;
  user_role?: 'customer' | 'driver';
};

export function readClaims(accessToken: string | undefined | null): AccessTokenClaims {
  if (!accessToken) return {};
  const payload = accessToken.split('.')[1];
  if (!payload) return {};
  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const json = new TextDecoder().decode(Uint8Array.from(atob(padded), (c) => c.charCodeAt(0)));
    return JSON.parse(json) as AccessTokenClaims;
  } catch {
    return {};
  }
}

/** True for a session that completed both sign-in steps (PLAN.md Section 2.2). */
export function isVerifiedToken(accessToken: string | undefined | null): boolean {
  return readClaims(accessToken).two_factor === true;
}
