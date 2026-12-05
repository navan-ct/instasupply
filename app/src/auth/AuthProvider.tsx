import type { Session } from '@supabase/supabase-js';
import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { getNetworkStateAsync } from 'expo-network';
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { subscribeToConnectivity } from '@/lib/connectivity';
import { USER_DATA_KEYS } from '@/lib/device-data';
import { encryptedStorage } from '@/lib/encrypted-storage';
import {
  authErrorCode,
  authErrorStatus,
  classifyCommonFailure,
  isTransportError,
  retryAfterSeconds,
  type CommonFailure,
} from '@/lib/errors';
import { toE164 } from '@/lib/format';
import { setSessionRejectedHandler } from '@/lib/functions';
import { isVerifiedToken, readClaims } from '@/lib/jwt';
import { AUTH_STORAGE_KEY, supabase } from '@/lib/supabase';

/** The second step must be finished within 5 minutes of the password step (PLAN.md Section 2.2). */
export const SECOND_FACTOR_WINDOW_MS = 5 * 60_000;
/** A new code can be requested 60 seconds after the last one (Supabase `sms.max_frequency`). */
export const RESEND_INTERVAL_MS = 60_000;
/** Supabase's default lifetime of an SMS code. Used only to tell an expired code from a wrong one. */
const SMS_CODE_LIFETIME_MS = 60_000;

export type Role = 'customer' | 'driver';

export type Profile = {
  id: string;
  role: Role;
  first_name: string;
  last_name: string;
  phone: string;
};

export type AuthState =
  | { status: 'checking' }
  | { status: 'launchError'; reason: 'offline' | 'profile' }
  | { status: 'signedOut'; notice: 'sessionEnded' | null }
  | { status: 'signedIn'; role: Role; userId: string; email: string | null; profile: Profile | null };

/** An unfinished sign-in: the password step succeeded and the phone code is awaited. */
export type SecondFactor = {
  phone: string;
  /** When the 5-minute limit ends (device clock). */
  deadline: number;
  codeSentAt: number;
  resendAvailableAt: number;
};

export type SignInError =
  | 'wrongCredentials'
  | 'tooManyAttempts'
  | 'accountUnusable'
  | 'codeNotSent'
  | CommonFailure;

export type VerifyError = 'wrongCode' | 'codeExpired' | 'tooManyAttempts' | 'timedOut' | CommonFailure;

export type ResendError = 'codeNotSent' | 'timedOut' | CommonFailure;

type Result<E> = { ok: true } | { ok: false; error: E };

type AuthContextValue = {
  state: AuthState;
  secondFactor: SecondFactor | null;
  /** A1: decides where the user starts. Also used by "Try again". */
  bootstrap: () => Promise<void>;
  /** A2: password step, challenge and code request, seen by the user as one step. */
  signIn: (email: string, password: string) => Promise<Result<SignInError>>;
  /** A3: verifies the phone code. */
  verifyCode: (code: string) => Promise<Result<VerifyError>>;
  resendCode: () => Promise<Result<ResendError>>;
  /** Ends an unfinished sign-in, for example "Back to sign in". */
  cancelSignIn: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

type ProfileResult = { kind: 'ok'; profile: Profile } | { kind: 'missing' } | { kind: 'unreachable' } | { kind: 'failed' };

/** The last profile read from the server, kept (encrypted) so the app can show it offline. */
const PROFILE_STORAGE_KEY = 'instasupply.profile';

async function fetchProfile(userId: string): Promise<ProfileResult> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, role, first_name, last_name, phone')
    .eq('id', userId)
    .maybeSingle();
  if (error) {
    if (isTransportError(error)) return { kind: 'unreachable' };
    // A request that fails while the device has no connection never reached the server.
    const network = await getNetworkStateAsync().catch(() => null);
    const offline = network?.isConnected === false || network?.isInternetReachable === false;
    return offline ? { kind: 'unreachable' } : { kind: 'failed' };
  }
  // Row-level security hides the row when the session is no longer verified.
  if (!data) return { kind: 'missing' };
  return { kind: 'ok', profile: data as Profile };
}

async function readCachedProfile(userId: string): Promise<Profile | null> {
  try {
    const raw = await encryptedStorage.getItem(PROFILE_STORAGE_KEY);
    const profile = raw ? (JSON.parse(raw) as Profile) : null;
    return profile?.id === userId ? profile : null;
  } catch {
    return null;
  }
}

/** Removes the session from this device. The server request that revokes it is best effort. */
async function endLocalSession() {
  await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'checking' });
  const [secondFactor, setSecondFactor] = useState<SecondFactor | null>(null);

  // Callbacks read the latest values through refs, updated as soon as each render commits.
  const stateRef = useRef(state);
  const secondFactorRef = useRef(secondFactor);
  useLayoutEffect(() => {
    stateRef.current = state;
    secondFactorRef.current = secondFactor;
  }, [state, secondFactor]);
  /** True while the app itself is ending a session, so the change is not reported as "ended". */
  const endingRef = useRef(false);

  const endSession = useCallback(async (notice: 'sessionEnded' | null) => {
    endingRef.current = true;
    try {
      // The session, the cached profile, the cart and the remembered drop-off point.
      await Promise.all([
        endLocalSession(),
        ...[PROFILE_STORAGE_KEY, ...USER_DATA_KEYS].map((key) => encryptedStorage.removeItem(key).catch(() => undefined)),
      ]);
    } finally {
      endingRef.current = false;
    }
    setSecondFactor(null);
    setState({ status: 'signedOut', notice });
  }, []);

  /** Shows the role's screens for a verified session. */
  const enterApp = useCallback(
    async (session: Session): Promise<'ok' | 'ended' | 'failed'> => {
      const role = readClaims(session.access_token).user_role;
      const result = await fetchProfile(session.user.id);
      if (result.kind === 'missing' || (!role && result.kind !== 'ok')) {
        await endSession('sessionEnded');
        return 'ended';
      }
      if (result.kind === 'failed') return 'failed';
      let profile: Profile | null;
      if (result.kind === 'ok') {
        profile = result.profile;
        void encryptedStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile)).catch(() => undefined);
      } else {
        profile = await readCachedProfile(session.user.id);
      }
      setSecondFactor(null);
      setState({
        status: 'signedIn',
        role: profile?.role ?? role!,
        userId: session.user.id,
        email: session.user.email ?? null,
        profile,
      });
      return 'ok';
    },
    [endSession],
  );

  const bootstrap = useCallback(async () => {
    setState({ status: 'checking' });

    // Read the stored session directly first: a password-only session from an unfinished
    // sign-in is discarded without being renewed.
    const raw = await encryptedStorage.getItem(AUTH_STORAGE_KEY).catch(() => null);
    let stored: { access_token?: string } | null = null;
    try {
      stored = raw ? JSON.parse(raw) : null;
    } catch {
      stored = null;
    }
    if (!stored?.access_token) {
      setState({ status: 'signedOut', notice: null });
      return;
    }
    if (!isVerifiedToken(stored.access_token)) {
      await endSession(null);
      return;
    }

    // Renews the token if it has expired.
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      if (isAuthRetryableFetchError(error)) setState({ status: 'launchError', reason: 'offline' });
      else await endSession('sessionEnded');
      return;
    }
    if (!data.session || !isVerifiedToken(data.session.access_token)) {
      await endSession('sessionEnded');
      return;
    }

    const outcome = await enterApp(data.session);
    if (outcome === 'failed') setState({ status: 'launchError', reason: 'profile' });
  }, [endSession, enterApp]);

  // Reads the stored session once when the app starts.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void bootstrap();
  }, [bootstrap]);

  // The session can end outside the app's control: the refresh token is rejected, or a renewed
  // token is no longer verified (UX.md Section 4.8).
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (stateRef.current.status !== 'signedIn' || endingRef.current) return;
      if (event === 'SIGNED_OUT') {
        setState({ status: 'signedOut', notice: 'sessionEnded' });
      } else if (event === 'TOKEN_REFRESHED' && !isVerifiedToken(session?.access_token)) {
        // Supabase calls listeners while it holds its lock, so the sign-out runs afterwards.
        setTimeout(() => void endSession('sessionEnded'), 0);
      }
    });
    return () => data.subscription.unsubscribe();
  }, [endSession]);

  // An Edge Function that rejects the session ends it, like a rejected token refresh.
  useEffect(() => {
    setSessionRejectedHandler(() => {
      if (stateRef.current.status === 'signedIn' && !endingRef.current) void endSession('sessionEnded');
    });
    return () => setSessionRejectedHandler(null);
  }, [endSession]);

  // Catching up (UX.md Section 4.4): reload the profile when the connection returns and when the
  // app comes back to the foreground. A profile that is no longer visible means the session ended.
  const signedIn = state.status === 'signedIn';
  useEffect(() => {
    if (!signedIn) return;
    let running = false;
    const refresh = async () => {
      if (running || stateRef.current.status !== 'signedIn') return;
      running = true;
      try {
        const { data } = await supabase.auth.getSession();
        if (!data.session) return;
        const result = await fetchProfile(data.session.user.id);
        if (result.kind === 'missing') {
          await endSession('sessionEnded');
        } else if (result.kind === 'ok') {
          void encryptedStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(result.profile)).catch(() => undefined);
          setState((current) => (current.status === 'signedIn' ? { ...current, profile: result.profile } : current));
        }
      } finally {
        running = false;
      }
    };
    const unsubscribe = subscribeToConnectivity((offline) => {
      if (!offline) void refresh();
    });
    const appState = AppState.addEventListener('change', (next) => {
      if (next === 'active') void refresh();
    });
    return () => {
      unsubscribe();
      appState.remove();
    };
  }, [signedIn, endSession]);

  const requestCode = useCallback(async (phone: string): Promise<Result<'codeNotSent' | 'accountUnusable' | CommonFailure> & { cooldownMs?: number }> => {
    const { error } = await supabase.auth.signInWithOtp({ phone: toE164(phone), options: { shouldCreateUser: false } });
    if (!error) return { ok: true };
    const code = authErrorCode(error);
    if (code === 'over_sms_send_rate_limit') {
      // A code was sent less than a minute ago and is still valid.
      const seconds = retryAfterSeconds(error) ?? RESEND_INTERVAL_MS / 1000;
      return { ok: true, cooldownMs: seconds * 1000 };
    }
    if (code === 'otp_disabled' || code === 'phone_provider_disabled' || code === 'user_not_found') {
      return { ok: false, error: 'accountUnusable' };
    }
    if (isTransportError(error)) return { ok: false, error: await classifyCommonFailure(error) };
    return { ok: false, error: 'codeNotSent' };
  }, []);

  const signIn = useCallback(
    async (email: string, password: string): Promise<Result<SignInError>> => {
      setSecondFactor(null);
      if (stateRef.current.status === 'signedOut' && stateRef.current.notice) {
        setState({ status: 'signedOut', notice: null });
      }

      const startedAt = Date.now();
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) {
        const code = authErrorCode(error);
        if (code === 'invalid_credentials') return { ok: false, error: 'wrongCredentials' };
        if (code === 'over_request_rate_limit' || authErrorStatus(error) === 429) {
          return { ok: false, error: 'tooManyAttempts' };
        }
        if (code === 'user_banned') return { ok: false, error: 'accountUnusable' };
        return { ok: false, error: await classifyCommonFailure(error) };
      }

      // From here on, any failure ends the unfinished sign-in so the next attempt starts cleanly.
      const fail = async (reason: SignInError): Promise<Result<SignInError>> => {
        await endLocalSession();
        return { ok: false, error: reason };
      };

      const phone = data.user.phone;
      if (!phone) return fail('accountUnusable');

      const challenge = await supabase.rpc('begin_second_factor');
      if (challenge.error) {
        if (challenge.error.hint === 'profile_missing') return fail('accountUnusable');
        return fail(isTransportError(challenge.error) ? await classifyCommonFailure(challenge.error) : 'server');
      }

      const sent = await requestCode(phone);
      if (!sent.ok) return fail(sent.error);

      const now = Date.now();
      const cooldown = sent.cooldownMs ?? RESEND_INTERVAL_MS;
      setSecondFactor({
        phone,
        deadline: startedAt + SECOND_FACTOR_WINDOW_MS,
        codeSentAt: now - (RESEND_INTERVAL_MS - cooldown),
        resendAvailableAt: now + cooldown,
      });
      return { ok: true };
    },
    [requestCode],
  );

  const verifyCode = useCallback(
    async (code: string): Promise<Result<VerifyError>> => {
      const pending = secondFactorRef.current;
      if (!pending || Date.now() >= pending.deadline) return { ok: false, error: 'timedOut' };

      const { data, error } = await supabase.auth.verifyOtp({ phone: toE164(pending.phone), token: code, type: 'sms' });
      if (error) {
        const errorCode = authErrorCode(error);
        if (errorCode === 'over_request_rate_limit' || authErrorStatus(error) === 429) {
          return { ok: false, error: 'tooManyAttempts' };
        }
        if (errorCode === 'otp_expired' || authErrorStatus(error) === 403) {
          // Supabase reports a wrong code and an expired code in the same way.
          const expired = Date.now() - pending.codeSentAt > SMS_CODE_LIFETIME_MS;
          return { ok: false, error: expired ? 'codeExpired' : 'wrongCode' };
        }
        return { ok: false, error: await classifyCommonFailure(error) };
      }

      // Supabase marks the session as verified only if the challenge was still open.
      if (!data.session || !isVerifiedToken(data.session.access_token)) {
        await endLocalSession();
        return { ok: false, error: 'timedOut' };
      }

      const outcome = await enterApp(data.session);
      if (outcome === 'ended') return { ok: false, error: 'timedOut' };
      if (outcome === 'failed') {
        // The sign-in is complete, but the profile could not be read. A1 offers "Try again".
        setSecondFactor(null);
        setState({ status: 'launchError', reason: 'profile' });
      }
      return { ok: true };
    },
    [enterApp],
  );

  const resendCode = useCallback(async (): Promise<Result<ResendError>> => {
    const pending = secondFactorRef.current;
    if (!pending || Date.now() >= pending.deadline) return { ok: false, error: 'timedOut' };
    const sent = await requestCode(pending.phone);
    if (!sent.ok) return { ok: false, error: sent.error === 'accountUnusable' ? 'codeNotSent' : sent.error };
    const now = Date.now();
    const cooldown = sent.cooldownMs ?? RESEND_INTERVAL_MS;
    setSecondFactor({
      ...pending,
      codeSentAt: sent.cooldownMs ? pending.codeSentAt : now,
      resendAvailableAt: now + cooldown,
    });
    return { ok: true };
  }, [requestCode]);

  const cancelSignIn = useCallback(async () => {
    // Never ends a completed sign-in, even if A3 is still closing when this is called.
    if (stateRef.current.status === 'signedIn') return;
    setSecondFactor(null);
    // Check the stored session too, so a screen closing late can never remove a verified one.
    const { data } = await supabase.auth.getSession();
    if (isVerifiedToken(data.session?.access_token)) return;
    await endLocalSession();
  }, []);

  const signOut = useCallback(() => endSession(null), [endSession]);

  const value = useMemo<AuthContextValue>(
    () => ({ state, secondFactor, bootstrap, signIn, verifyCode, resendCode, cancelSignIn, signOut }),
    [state, secondFactor, bootstrap, signIn, verifyCode, resendCode, cancelSignIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
