import { AuthError, type Authenticate, type Caller, type Role } from './ports.ts';

export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

/**
 * Every refusal has its own code, so the app can show a specific message (PLAN.md Section 6).
 * Messages never reach the user; they help when reading logs.
 */
export function fail(status: number, code: string, extra: Record<string, unknown> = {}): Response {
  return json(status, { error: { code, ...extra } });
}

/** Reads a JSON object body. Returns null for anything else. */
export async function readJsonObject(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = await req.json();
    return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** True when the object has exactly the allowed keys (some may be optional). */
export function hasOnlyKeys(value: Record<string, unknown>, required: string[], optional: string[] = []): boolean {
  const allowed = new Set([...required, ...optional]);
  return Object.keys(value).every((k) => allowed.has(k)) && required.every((k) => k in value);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: unknown): value is string => typeof value === 'string' && UUID.test(value);

/** Authenticates the caller and checks the role. Returns a Response when the caller is refused. */
export async function requireCaller(
  req: Request,
  authenticate: Authenticate,
  role: Role,
): Promise<Caller | Response> {
  try {
    const caller = await authenticate(req);
    if (caller.role !== role) return fail(403, 'wrong_role');
    return caller;
  } catch (error) {
    if (error instanceof AuthError) return fail(error.status, error.code);
    throw error;
  }
}

/** Wraps a handler so unexpected errors are logged and reported without details. */
export function serveHandler(handler: (req: Request) => Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    if (req.method !== 'POST') return fail(405, 'method_not_allowed');
    try {
      return await handler(req);
    } catch (error) {
      console.error(error);
      return fail(500, 'server_error');
    }
  };
}
