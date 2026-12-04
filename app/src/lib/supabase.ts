import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

import { encryptedStorage } from './encrypted-storage';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url || !publishableKey) {
  throw new Error(
    'Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Copy app/.env.example to app/.env.local.',
  );
}

/** Requests that take longer than this fail with a timeout, so the app can tell the user. */
export const REQUEST_TIMEOUT_MS = 15_000;
export const TIMEOUT_MESSAGE = 'REQUEST_TIMEOUT';

const fetchWithTimeout: typeof fetch = (input, init) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  init?.signal?.addEventListener('abort', () => controller.abort());
  return fetch(input, { ...init, signal: controller.signal })
    .catch((error: unknown) => {
      if (controller.signal.aborted && !init?.signal?.aborted) throw new Error(TIMEOUT_MESSAGE);
      throw error;
    })
    .finally(() => clearTimeout(timer));
};

/** The key under which the encrypted session is stored on the device. */
export const AUTH_STORAGE_KEY = 'instasupply.auth';

export const supabase = createClient(url, publishableKey, {
  auth: {
    storage: encryptedStorage,
    storageKey: AUTH_STORAGE_KEY,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
  global: { fetch: fetchWithTimeout },
});

// Refresh tokens only while the app is in the foreground. Supabase recommends this for React
// Native, because timers do not run reliably in the background.
AppState.addEventListener('change', (state) => {
  if (state === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});
