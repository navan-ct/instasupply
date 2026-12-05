/**
 * Prices, limits and distances (PLAN.md Section 4.1). The app uses the same rules to show the
 * delivery fee in the cart, but only these server-side amounts are charged.
 */

export const MAX_UNITS_PER_PRODUCT = 10;
export const MAX_UNITS_PER_ORDER = 20;
export const MAX_NOTE_LENGTH = 200;

export type Store = {
  latitude: number;
  longitude: number;
  base_fee_cents: number;
  fee_per_km_cents: number;
  max_distance_km: number;
};

export type Product = {
  id: string;
  name: string;
  price_cents: number;
  is_available: boolean;
};

export type CartLine = { product_id: string; quantity: number };
export type Point = { latitude: number; longitude: number };

const EARTH_RADIUS_KM = 6371.0088;

/** Straight-line (great-circle) distance in kilometres. */
export function distanceKm(a: Point, b: Point): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * The distance shown to the customer and used for the fee and the range check: kilometres rounded
 * to one decimal, so "4.2 km" on screen always gives the fee for 4.2 km.
 */
export function roundedDistanceKm(a: Point, b: Point): number {
  return Math.round(distanceKm(a, b) * 10) / 10;
}

/** $2.99 + $0.99 per km, rounded to the nearest cent. 4.2 km gives 715 cents. */
export function deliveryFeeCents(store: Store, km: number): number {
  return Math.round(store.base_fee_cents + store.fee_per_km_cents * km);
}

export type PricedLine = {
  product_id: string;
  product_name: string;
  unit_price_cents: number;
  quantity: number;
};

export type Quote = {
  lines: PricedLine[];
  item_count: number;
  items_subtotal_cents: number;
  delivery_distance_km: number;
  delivery_fee_cents: number;
  total_cents: number;
};

export type QuoteError =
  | { code: 'product_unavailable'; product_ids: string[] }
  | { code: 'quantity_limit' }
  | { code: 'out_of_range'; distance_km: number; max_distance_km: number }
  | { code: 'note_too_long' };

/**
 * Prices a cart from the database's products and the drop-off point. Prices or fees sent by the
 * app are never used.
 */
export function quoteOrder(
  lines: CartLine[],
  products: Product[],
  store: Store,
  dropoff: Point,
  note: string,
): { ok: true; quote: Quote } | { ok: false; error: QuoteError } {
  if (note.length > MAX_NOTE_LENGTH) return { ok: false, error: { code: 'note_too_long' } };

  const ids = new Set<string>();
  let units = 0;
  for (const line of lines) {
    if (ids.has(line.product_id)) return { ok: false, error: { code: 'quantity_limit' } };
    ids.add(line.product_id);
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > MAX_UNITS_PER_PRODUCT) {
      return { ok: false, error: { code: 'quantity_limit' } };
    }
    units += line.quantity;
  }
  if (lines.length === 0 || units > MAX_UNITS_PER_ORDER) return { ok: false, error: { code: 'quantity_limit' } };

  const byId = new Map(products.map((p) => [p.id, p]));
  const unavailable = lines.filter((l) => !byId.get(l.product_id)?.is_available).map((l) => l.product_id);
  if (unavailable.length > 0) return { ok: false, error: { code: 'product_unavailable', product_ids: unavailable } };

  const km = roundedDistanceKm(store, dropoff);
  const maxKm = Number(store.max_distance_km);
  if (km > maxKm) return { ok: false, error: { code: 'out_of_range', distance_km: km, max_distance_km: maxKm } };

  const priced: PricedLine[] = lines.map((l) => {
    const p = byId.get(l.product_id)!;
    return { product_id: p.id, product_name: p.name, unit_price_cents: p.price_cents, quantity: l.quantity };
  });
  const subtotal = priced.reduce((sum, l) => sum + l.unit_price_cents * l.quantity, 0);
  const fee = deliveryFeeCents(store, km);
  return {
    ok: true,
    quote: {
      lines: priced,
      item_count: units,
      items_subtotal_cents: subtotal,
      delivery_distance_km: km,
      delivery_fee_cents: fee,
      total_cents: subtotal + fee,
    },
  };
}
