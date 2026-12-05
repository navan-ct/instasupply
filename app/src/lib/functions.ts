import { FunctionsFetchError, FunctionsHttpError, FunctionsRelayError } from '@supabase/supabase-js';

import { classifyCommonFailure, type CommonFailure } from './errors';
import { supabase } from './supabase';

export type FunctionFailure = {
  ok: false;
  /** The server's refusal code (PLAN.md Section 6), or a common failure. */
  code: string | CommonFailure;
  details: Record<string, unknown>;
};

export type FunctionResult<T> = { ok: true; data: T } | FunctionFailure;

let onSessionRejected: (() => void) | null = null;

/** Set by the auth provider: a rejected session follows the session-ended flow (UX.md Section 4.8). */
export function setSessionRejectedHandler(handler: (() => void) | null) {
  onSessionRejected = handler;
}

/** Calls an Edge Function and turns every failure into a code the screen can map to a message. */
export async function callFunction<T>(name: string, body: Record<string, unknown>): Promise<FunctionResult<T>> {
  const { data, error } = await supabase.functions.invoke<T>(name, { body });
  if (!error) return { ok: true, data: data as T };

  if (error instanceof FunctionsHttpError) {
    const response = error.context as Response;
    let payload: { error?: { code?: string } & Record<string, unknown> } | null = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    const code = payload?.error?.code ?? 'server';
    if (response.status === 401 && code === 'not_verified') onSessionRejected?.();
    return { ok: false, code, details: payload?.error ?? {} };
  }

  if (error instanceof FunctionsFetchError) {
    return { ok: false, code: await classifyCommonFailure(error.context ?? error), details: {} };
  }
  if (error instanceof FunctionsRelayError) return { ok: false, code: 'server', details: {} };
  return { ok: false, code: await classifyCommonFailure(error), details: {} };
}
