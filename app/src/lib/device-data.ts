/**
 * Keys of the data the app keeps on the device for the signed-in user. All of it is removed when
 * the user signs out or the session ends (UX.md Section 4.8).
 */
export const CART_STORAGE_KEY = 'instasupply.cart';
export const DROPOFF_MEMORY_KEY = 'instasupply.dropoff-memory';

export const USER_DATA_KEYS = [CART_STORAGE_KEY, DROPOFF_MEMORY_KEY] as const;
