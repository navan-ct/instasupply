import type { PushMessage, PushSender, SendResult } from './ports.ts';

/** The fields of a Google service account key that are needed to call FCM. */
type ServiceAccount = { project_id: string; client_email: string; private_key: string; token_uri?: string };

const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const DEFAULT_TOKEN_URI = 'https://oauth2.googleapis.com/token';
/** The Android notification channel the app creates (UX.md Section 8.1). */
export const DELIVERIES_CHANNEL_ID = 'deliveries';

export function parseServiceAccount(raw: string | undefined): ServiceAccount {
  if (!raw) throw new Error('Missing FCM_SERVICE_ACCOUNT');
  const account = JSON.parse(raw) as ServiceAccount;
  if (!account.project_id || !account.client_email || !account.private_key) {
    throw new Error('FCM_SERVICE_ACCOUNT is not a service account key');
  }
  return account;
}

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const encodeJson = (value: unknown) => base64url(new TextEncoder().encode(JSON.stringify(value)));

async function importPrivateKey(pem: string): Promise<CryptoKey> {
  const body = pem.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
  return await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
}

/**
 * Sends notifications with the FCM HTTP v1 API. The OAuth access token is created from the
 * service account (a signed JWT exchanged at Google's token endpoint) and reused until shortly
 * before it expires.
 */
export function fcmSender(account: ServiceAccount, fetchImpl: typeof fetch = fetch): PushSender {
  let cached: { token: string; expiresAt: number } | null = null;
  let key: Promise<CryptoKey> | null = null;

  async function accessToken(): Promise<string> {
    if (cached && cached.expiresAt > Date.now() + 60_000) return cached.token;
    key ??= importPrivateKey(account.private_key);
    const now = Math.floor(Date.now() / 1000);
    const tokenUri = account.token_uri ?? DEFAULT_TOKEN_URI;
    const unsigned = `${encodeJson({ alg: 'RS256', typ: 'JWT' })}.${encodeJson({
      iss: account.client_email,
      scope: SCOPE,
      aud: tokenUri,
      iat: now,
      exp: now + 3600,
    })}`;
    const signature = new Uint8Array(
      await crypto.subtle.sign('RSASSA-PKCS1-v1_5', await key, new TextEncoder().encode(unsigned)),
    );
    const response = await fetchImpl(tokenUri, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: `${unsigned}.${base64url(signature)}`,
      }),
    });
    if (!response.ok) throw new Error(`Google token request failed (${response.status}): ${await response.text()}`);
    const result = (await response.json()) as { access_token: string; expires_in: number };
    cached = { token: result.access_token, expiresAt: Date.now() + result.expires_in * 1000 };
    return cached.token;
  }

  return {
    async send(token: string, message: PushMessage): Promise<SendResult> {
      const response = await fetchImpl(
        `https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await accessToken()}` },
          body: JSON.stringify({
            message: {
              token,
              notification: { title: message.title, body: message.body },
              data: message.data,
              android: {
                priority: 'HIGH',
                notification: {
                  channel_id: DELIVERIES_CHANNEL_ID,
                  // One notification per delivery: a cancellation replaces the assignment.
                  tag: message.data.delivery_id,
                  default_sound: true,
                },
              },
            },
          }),
        },
      );
      if (response.ok) return 'sent';

      const text = await response.text();
      // UNREGISTERED: the app was uninstalled or the token was replaced. INVALID_ARGUMENT about the
      // token: it was never valid. Either way the token is useless.
      if (
        response.status === 404 ||
        text.includes('UNREGISTERED') ||
        (response.status === 400 && /registration token/i.test(text))
      ) {
        return 'invalid_token';
      }
      console.error(`FCM send failed (${response.status}): ${text}`);
      return 'failed';
    },
  };
}
