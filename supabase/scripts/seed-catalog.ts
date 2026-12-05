/**
 * Creates or updates the store, the products and their photos (PLAN.md Section 8, assumptions 5 and 9).
 *
 * Usage (Node 22.6 or later runs TypeScript directly):
 *   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SECRET_KEY=<secret or service_role key> \
 *     node supabase/scripts/seed-catalog.ts
 *
 * Product ids are fixed, so running the script again updates the same rows. Photos are uploaded
 * from supabase/seed/product-images to the public `product-images` bucket.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const STORE = {
  id: 1,
  name: 'InstaSupply Downtown',
  address: '460 King St W, Toronto, ON M5V 1L7',
  latitude: 43.6446,
  longitude: -79.3972,
  base_fee_cents: 299,
  fee_per_km_cents: 99,
  max_distance_km: 15,
};

const PRODUCTS = [
  {
    id: '0b0e2c1a-5d0f-4c11-9a01-000000000001',
    name: 'Drywall Screws',
    description: '#6 × 1-1/4 in coarse-thread screws for hanging drywall on wood studs. Box of 250.',
    price_cents: 899,
    image: 'drywall-screws.jpg',
  },
  {
    id: '0b0e2c1a-5d0f-4c11-9a01-000000000002',
    name: 'Duct Tape',
    description: 'A 48 mm × 30 m roll of strong, flexible tape for patching, sealing and bundling.',
    price_cents: 799,
    image: 'duct-tape.jpg',
  },
  {
    id: '0b0e2c1a-5d0f-4c11-9a01-000000000003',
    name: 'Leather Work Gloves',
    description: 'Grain leather gloves with an elastic wrist, for handling lumber, block and metal. One pair, size large.',
    price_cents: 1499,
    image: 'leather-work-gloves.jpg',
  },
  {
    id: '0b0e2c1a-5d0f-4c11-9a01-000000000004',
    name: 'Tape Measure, 5 m',
    description: 'A 5 m / 16 ft tape with metric and imperial markings, a blade lock and a belt clip.',
    price_cents: 1699,
    image: 'tape-measure.jpg',
  },
  {
    id: '0b0e2c1a-5d0f-4c11-9a01-000000000005',
    name: 'Paint Roller Kit',
    description: 'A 9 in roller frame, a 10 mm nap cover and a paint tray, for walls and ceilings.',
    price_cents: 1499,
    image: 'paint-roller-kit.jpg',
  },
  {
    id: '0b0e2c1a-5d0f-4c11-9a01-000000000006',
    name: 'Electrical Tape',
    description: 'A 19 mm × 20 m roll of black vinyl tape for insulating and bundling wires.',
    price_cents: 399,
    image: 'electrical-tape.jpg',
  },
  {
    id: '0b0e2c1a-5d0f-4c11-9a01-000000000007',
    name: 'Masonry Drill Bits, 3 Pack',
    description: 'Carbide-tipped bits for brick, block and concrete, in 6, 8 and 10 mm sizes.',
    price_cents: 1999,
    image: 'masonry-drill-bits.jpg',
  },
  {
    id: '0b0e2c1a-5d0f-4c11-9a01-000000000008',
    name: 'Hard Hat',
    description: 'A yellow hard hat with an adjustable ratchet suspension.',
    price_cents: 2499,
    image: 'hard-hat.jpg',
  },
];

const url = process.env.SUPABASE_URL?.replace(/\/$/, '');
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error('Set SUPABASE_URL and SUPABASE_SECRET_KEY.');
  process.exit(1);
}

const headers: Record<string, string> = { apikey: key };
if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;

async function call(method: string, path: string, body: BodyInit, extraHeaders: Record<string, string>) {
  const response = await fetch(`${url}${path}`, { method, headers: { ...headers, ...extraHeaders }, body });
  if (!response.ok) throw new Error(`${method} ${path} failed (${response.status}): ${await response.text()}`);
}

const here = dirname(fileURLToPath(import.meta.url));
const imagesDir = join(here, '../seed/product-images');

for (const product of PRODUCTS) {
  await call('POST', `/storage/v1/object/product-images/${product.image}`, readFileSync(join(imagesDir, product.image)), {
    'Content-Type': 'image/jpeg',
    'Cache-Control': '3600',
    'x-upsert': 'true',
  });
}
console.log(`Uploaded ${PRODUCTS.length} photos.`);

const json = { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' };
await call('POST', '/rest/v1/store?on_conflict=id', JSON.stringify(STORE), json);
console.log(`Saved store: ${STORE.name}`);

await call(
  'POST',
  '/rest/v1/products?on_conflict=id',
  JSON.stringify(
    PRODUCTS.map(({ image, ...p }, index) => ({ ...p, image_path: image, is_available: true, sort_order: index + 1 })),
  ),
  json,
);
console.log(`Saved ${PRODUCTS.length} products.`);
