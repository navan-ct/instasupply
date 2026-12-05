import { getCalendars } from 'expo-localization';

/**
 * Masks a phone number except for its last four digits (UX.md Section 4.6).
 * "+14165550101" becomes "+1 ••• ••• 0101".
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

/** Returns the phone number in E.164 form ("+14165550101"). Supabase stores it without the "+". */
export function toE164(phone: string): string {
  return phone.startsWith('+') ? phone : `+${phone}`;
}

/** Canadian dollars from cents: 715 becomes "$7.15" (UX.md Section 4.6). */
export function formatMoney(cents: number): string {
  const negative = cents < 0;
  const [whole, fraction] = (Math.abs(cents) / 100).toFixed(2).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${negative ? '−' : ''}$${grouped}.${fraction}`;
}

/** Kilometres with one decimal: "4.2 km". */
export function formatKm(km: number): string {
  return `${km.toFixed(1)} km`;
}

/** "1 item", "3 items". */
export function formatItemCount(count: number): string {
  return `${count} ${count === 1 ? 'item' : 'items'}`;
}

/** The short order reference shared by the customer and the driver: "#7F3A2C". */
export function orderNumber(orderId: string): string {
  return `#${orderId.replace(/-/g, '').slice(0, 6).toUpperCase()}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function uses24HourClock(): boolean {
  try {
    return getCalendars()[0]?.uses24hourClock ?? false;
  } catch {
    return false;
  }
}

/** Local time following the device's 12- or 24-hour setting: "2:35 PM" or "14:35". */
export function formatClock(value: string | Date): string {
  const d = new Date(value);
  const minutes = String(d.getMinutes()).padStart(2, '0');
  if (uses24HourClock()) return `${String(d.getHours()).padStart(2, '0')}:${minutes}`;
  const hours = d.getHours() % 12 || 12;
  return `${hours}:${minutes} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
}

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** "Dec 3", or "Dec 3, 2025" for another year. */
export function formatDate(value: string | Date, now = new Date()): string {
  const d = new Date(value);
  const base = `${MONTHS[d.getMonth()]} ${d.getDate()}`;
  return d.getFullYear() === now.getFullYear() ? base : `${base}, ${d.getFullYear()}`;
}

/** Today's times show the time only; older times also show the date: "Dec 3, 2:35 PM". */
export function formatTime(value: string | Date, now = new Date()): string {
  const d = new Date(value);
  return sameDay(d, now) ? formatClock(d) : `${formatDate(d, now)}, ${formatClock(d)}`;
}

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;

/** Time since an update: "just now", "12 seconds ago", "3 minutes ago", "2 hours ago". */
export function formatAgo(value: string | Date, now = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - new Date(value).getTime()) / 1000));
  if (seconds < 10) return 'just now';
  if (seconds < 60) return `${plural(seconds, 'second')} ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${plural(minutes, 'minute')} ago`;
  return `${plural(Math.floor(minutes / 60), 'hour')} ago`;
}

/** "Placed today at 2:35 PM" or "Placed on Dec 3 at 2:35 PM". */
export function formatPlaced(value: string | Date, now = new Date()): string {
  const d = new Date(value);
  return sameDay(d, now) ? `Placed today at ${formatClock(d)}` : `Placed on ${formatDate(d, now)} at ${formatClock(d)}`;
}
