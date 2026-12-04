import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import Storage from 'expo-sqlite/kv-store';

/**
 * Storage for the Supabase session, encrypted at rest (PLAN.md Section 2.3).
 *
 * A 256-bit AES-GCM key is kept in the iOS Keychain or the Android Keystore (expo-secure-store).
 * The encrypted session is kept in an on-device key-value store (expo-sqlite), because a
 * session is too large for some Keychain versions.
 */

const KEY_NAME = 'instasupply.storage-key';
const SECURE_OPTIONS: SecureStore.SecureStoreOptions = {
  // Readable after the first unlock, so a token can be refreshed while the app runs in the
  // background. Never copied to another device.
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

let keyPromise: Promise<AESEncryptionKey> | null = null;

async function loadOrCreateKey(): Promise<AESEncryptionKey> {
  const stored = await SecureStore.getItemAsync(KEY_NAME, SECURE_OPTIONS);
  if (stored) return AESEncryptionKey.import(stored, 'hex');
  const key = await AESEncryptionKey.generate();
  await SecureStore.setItemAsync(KEY_NAME, await key.encoded('hex'), SECURE_OPTIONS);
  return key;
}

function getKey(): Promise<AESEncryptionKey> {
  keyPromise ??= loadOrCreateKey().catch((error) => {
    keyPromise = null;
    throw error;
  });
  return keyPromise;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const encryptedStorage = {
  async getItem(name: string): Promise<string | null> {
    const sealed = await Storage.getItemAsync(name);
    if (sealed == null) return null;
    try {
      const key = await getKey();
      const bytes = await aesDecryptAsync(AESSealedData.fromCombined(sealed), key, { output: 'bytes' });
      return decoder.decode(bytes as Uint8Array);
    } catch {
      // The key no longer matches (for example, after a restore from backup). The stored value
      // cannot be read, so it is discarded and the user signs in again.
      await Storage.removeItemAsync(name);
      return null;
    }
  },

  async setItem(name: string, value: string): Promise<void> {
    const key = await getKey();
    const sealed = await aesEncryptAsync(encoder.encode(value), key);
    await Storage.setItemAsync(name, await sealed.combined('base64'));
  },

  async removeItem(name: string): Promise<void> {
    await Storage.removeItemAsync(name);
  },
};
