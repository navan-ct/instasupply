import { addNetworkStateListener, getNetworkStateAsync, type NetworkState } from 'expo-network';

/**
 * Whether the device is offline, shared by every screen (UX.md Section 4.4).
 *
 * The system reports when the connection drops, but it does not always report when the connection
 * comes back. While offline, the app therefore checks every few seconds whether it can reach the
 * server again.
 */

type Listener = (offline: boolean) => void;

const RECHECK_MS = 4000;
const PROBE_TIMEOUT_MS = 4000;

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const apiKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';

let offline = false;
let started = false;
let recheck: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<Listener>();

const isOfflineState = (state: NetworkState) => state.isConnected === false || state.isInternetReachable === false;

function set(next: boolean) {
  if (next === offline) return;
  offline = next;
  listeners.forEach((listener) => listener(offline));
  if (offline && !recheck) recheck = setInterval(() => void probe(), RECHECK_MS);
  if (!offline && recheck) {
    clearInterval(recheck);
    recheck = null;
  }
}

/** True when the server answers, whatever the status code. */
async function serverReachable(): Promise<boolean> {
  if (!url) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    await fetch(`${url}/auth/v1/health`, { headers: { apikey: apiKey }, signal: controller.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function probe() {
  const state = await getNetworkStateAsync().catch(() => null);
  if (state && !isOfflineState(state)) {
    set(false);
    return;
  }
  if (await serverReachable()) set(false);
}

function start() {
  if (started) return;
  started = true;
  addNetworkStateListener((state) => set(isOfflineState(state)));
  void getNetworkStateAsync()
    .then((state) => set(isOfflineState(state)))
    .catch(() => undefined);
}

export function isOffline(): boolean {
  start();
  return offline;
}

/** Calls `listener` whenever the device goes offline or comes back online. */
export function subscribeToConnectivity(listener: Listener): () => void {
  start();
  listeners.add(listener);
  return () => listeners.delete(listener);
}
