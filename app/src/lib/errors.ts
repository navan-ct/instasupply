import { isAuthApiError, isAuthError, isAuthRetryableFetchError } from '@supabase/supabase-js';
import { getNetworkStateAsync } from 'expo-network';

import { TIMEOUT_MESSAGE } from './supabase';

/** Failures that every screen reports in the same way (UX.md Section 4.3). */
export type CommonFailure = 'offline' | 'timeout' | 'server';

export const COMMON_MESSAGES: Record<CommonFailure, string> = {
  offline: "You're offline. Check your connection and try again.",
  timeout: 'This is taking longer than usual. Please try again.',
  server: 'Something went wrong. Please try again.',
};

function messageOf(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error) return String(error.message);
  return String(error ?? '');
}

/** True when the request never got a response: no connection, or it timed out. */
export function isTransportError(error: unknown): boolean {
  if (isAuthRetryableFetchError(error)) return true;
  const message = messageOf(error);
  return (
    message.includes(TIMEOUT_MESSAGE) ||
    message.includes('Network request failed') ||
    message.includes('Failed to fetch')
  );
}

/** Works out which common message applies to a failed request. */
export async function classifyCommonFailure(error: unknown): Promise<CommonFailure> {
  if (messageOf(error).includes(TIMEOUT_MESSAGE)) return 'timeout';
  if (isTransportError(error)) {
    const network = await getNetworkStateAsync().catch(() => null);
    return network?.isInternetReachable === false || network?.isConnected === false ? 'offline' : 'timeout';
  }
  return 'server';
}

/** The error code that Supabase Auth returns, such as "invalid_credentials". */
export function authErrorCode(error: unknown): string | undefined {
  return isAuthError(error) ? error.code : undefined;
}

export function authErrorStatus(error: unknown): number | undefined {
  return isAuthApiError(error) ? error.status : undefined;
}

/** Reads "after 42 seconds" from Supabase's rate-limit message, if present. */
export function retryAfterSeconds(error: unknown): number | undefined {
  const match = /after (\d+) seconds?/i.exec(messageOf(error));
  return match ? Number(match[1]) : undefined;
}
