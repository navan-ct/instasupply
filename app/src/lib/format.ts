/**
 * Masks a phone number except for its last four digits (UX.md Section 4.6).
 * "+15550100001" becomes "+1 ••• ••• 0001".
 */
export function maskPhone(phone: string | null | undefined): string {
  const digits = (phone ?? '').replace(/\D/g, '');
  if (digits.length < 4) return '';
  const last4 = digits.slice(-4);
  // North American numbers: country code 1 followed by 10 digits.
  if (digits.length === 11 && digits.startsWith('1')) return `+1 ••• ••• ${last4}`;
  return `••• ••• ${last4}`;
}

/** Formats a number of seconds as "0:42". */
export function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.ceil(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Returns the phone number in E.164 form ("+15550100001"). Supabase stores it without the "+". */
export function toE164(phone: string): string {
  return phone.startsWith('+') ? phone : `+${phone}`;
}
