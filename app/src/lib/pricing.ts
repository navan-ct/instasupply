/**
 * The same price rules as the server (supabase/functions/_shared/pricing.ts). The app uses them
 * only to show the delivery fee before the order is placed; the server recalculates every amount.
 */

export const MAX_UNITS_PER_PRODUCT = 10;
export const MAX_UNITS_PER_ORDER = 20;
export const MAX_NOTE_LENGTH = 200;

export type Point = { latitude: number; longitude: number };
export type FeeRules = { base_fee_cents: number; fee_per_km_cents: number; max_distance_km: number };

const EARTH_RADIUS_KM = 6371.0088;

/** Straight-line distance in km, rounded to one decimal as shown on screen. */
export function distanceKm(a: Point, b: Point): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  const km = 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
  return Math.round(km * 10) / 10;
}

export function deliveryFeeCents(rules: FeeRules, km: number): number {
  return Math.round(rules.base_fee_cents + rules.fee_per_km_cents * km);
}

export function isInRange(rules: FeeRules, km: number): boolean {
  return km <= Number(rules.max_distance_km);
}
