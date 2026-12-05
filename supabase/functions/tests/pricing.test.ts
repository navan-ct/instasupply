import { assertEquals } from 'jsr:@std/assert@1';

import { deliveryFeeCents, distanceKm, quoteOrder, roundedDistanceKm } from '../_shared/pricing.ts';
import { PRODUCTS, STORE } from './fakes.ts';

const [screws, tape, gloves] = PRODUCTS;

/** A point the given number of kilometres north of the store. */
const north = (km: number) => ({ latitude: STORE.latitude + km / 111.195, longitude: STORE.longitude });

Deno.test('distance is the straight-line distance in km', () => {
  assertEquals(Math.round(distanceKm(STORE, north(4.2)) * 1000) / 1000, 4.2);
  assertEquals(roundedDistanceKm(STORE, north(4.249)), 4.2);
  assertEquals(roundedDistanceKm(STORE, STORE), 0);
});

Deno.test('delivery fee is $2.99 plus $0.99 per km, rounded to the cent', () => {
  assertEquals(deliveryFeeCents(STORE, 4.2), 715);
  assertEquals(deliveryFeeCents(STORE, 0), 299);
  assertEquals(deliveryFeeCents(STORE, 15), 1784);
});

Deno.test('quote uses database prices, not anything sent by the app', () => {
  const result = quoteOrder(
    [
      { product_id: screws.id, quantity: 2 },
      { product_id: tape.id, quantity: 1 },
    ],
    PRODUCTS,
    STORE,
    north(4.2),
    'Buzzer 204',
  );
  assertEquals(result.ok, true);
  if (!result.ok) return;
  assertEquals(result.quote.items_subtotal_cents, 2 * 899 + 749);
  assertEquals(result.quote.item_count, 3);
  assertEquals(result.quote.delivery_distance_km, 4.2);
  assertEquals(result.quote.delivery_fee_cents, 715);
  assertEquals(result.quote.total_cents, 2547 + 715);
  assertEquals(result.quote.lines[0], { product_id: screws.id, product_name: 'Drywall Screws', unit_price_cents: 899, quantity: 2 });
});

Deno.test('quote refuses more than 10 of one product', () => {
  const result = quoteOrder([{ product_id: screws.id, quantity: 11 }], PRODUCTS, STORE, north(1), '');
  assertEquals(result, { ok: false, error: { code: 'quantity_limit' } });
});

Deno.test('quote refuses zero, negative and fractional quantities', () => {
  for (const quantity of [0, -1, 1.5]) {
    const result = quoteOrder([{ product_id: screws.id, quantity }], PRODUCTS, STORE, north(1), '');
    assertEquals(result, { ok: false, error: { code: 'quantity_limit' } });
  }
});

Deno.test('quote refuses more than 20 units per order', () => {
  const result = quoteOrder(
    [
      { product_id: screws.id, quantity: 10 },
      { product_id: tape.id, quantity: 10 },
    ],
    PRODUCTS,
    STORE,
    north(1),
    '',
  );
  assertEquals(result.ok, true);
  const tooMany = quoteOrder(
    [
      { product_id: screws.id, quantity: 10 },
      { product_id: tape.id, quantity: 10 },
      { product_id: gloves.id, quantity: 1 },
    ],
    PRODUCTS.map((p) => ({ ...p, is_available: true })),
    STORE,
    north(1),
    '',
  );
  assertEquals(tooMany, { ok: false, error: { code: 'quantity_limit' } });
});

Deno.test('quote refuses the same product listed twice', () => {
  const result = quoteOrder(
    [
      { product_id: screws.id, quantity: 6 },
      { product_id: screws.id, quantity: 6 },
    ],
    PRODUCTS,
    STORE,
    north(1),
    '',
  );
  assertEquals(result, { ok: false, error: { code: 'quantity_limit' } });
});

Deno.test('quote refuses an empty cart', () => {
  assertEquals(quoteOrder([], PRODUCTS, STORE, north(1), ''), { ok: false, error: { code: 'quantity_limit' } });
});

Deno.test('quote names unavailable and unknown products', () => {
  const unknown = '99999999-9999-4999-8999-999999999999';
  const result = quoteOrder(
    [
      { product_id: gloves.id, quantity: 1 },
      { product_id: unknown, quantity: 1 },
      { product_id: tape.id, quantity: 1 },
    ],
    PRODUCTS,
    STORE,
    north(1),
    '',
  );
  assertEquals(result, { ok: false, error: { code: 'product_unavailable', product_ids: [gloves.id, unknown] } });
});

Deno.test('quote refuses drop-off points beyond 15 km', () => {
  assertEquals(quoteOrder([{ product_id: tape.id, quantity: 1 }], PRODUCTS, STORE, north(15.04), '').ok, true);
  assertEquals(quoteOrder([{ product_id: tape.id, quantity: 1 }], PRODUCTS, STORE, north(18.3), ''), {
    ok: false,
    error: { code: 'out_of_range', distance_km: 18.3, max_distance_km: 15 },
  });
});

Deno.test('quote refuses notes over 200 characters', () => {
  assertEquals(quoteOrder([{ product_id: tape.id, quantity: 1 }], PRODUCTS, STORE, north(1), 'x'.repeat(200)).ok, true);
  assertEquals(quoteOrder([{ product_id: tape.id, quantity: 1 }], PRODUCTS, STORE, north(1), 'x'.repeat(201)), {
    ok: false,
    error: { code: 'note_too_long' },
  });
});
