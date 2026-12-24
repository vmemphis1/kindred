import type { PartnerSession, PartnerSessionStatus } from '../types';
import type { PartnerInvite } from './share';

const ENDPOINT = '/api/partner-session';
const TIMEOUT_MS = 15_000;

type SessionKey = Pick<PartnerSession, 'id' | 'token'>;

export type PartnerSessionResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      error: string;
      /** The session is over for good. Any other failure may pass, so the session must be kept. */
      ended: boolean;
      retryAfterMs?: number;
    };

/** Each app makes its own token, so a request whose answer got lost can safely be sent again. */
export function createSessionToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function send<T>(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  options: { path?: string; key?: SessionKey; body?: unknown; keepalive?: boolean },
): Promise<PartnerSessionResult<T>> {
  const { path = '', key, body, keepalive } = options;
  try {
    const res = await fetch(ENDPOINT + path, {
      method,
      // The token is all the server needs. Leave the account cookie out of it.
      credentials: 'omit',
      cache: 'no-store',
      keepalive,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        ...(key ? { Authorization: `Bearer ${key.id}.${key.token}` } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.ok) return { ok: true, data: (await res.json()) as T };

    const details = (await res.json().catch(() => null)) as { error?: string; code?: string } | null;
    const retryAfterSeconds = Number(res.headers.get('Retry-After'));
    return {
      ok: false,
      error: details?.error ?? 'Something went wrong. Please try again.',
      ended: details?.code === 'session_ended',
      ...(retryAfterSeconds > 0 ? { retryAfterMs: retryAfterSeconds * 1000 } : {}),
    };
  } catch {
    return {
      ok: false,
      error: 'Could not connect. Check your connection and try again.',
      ended: false,
    };
  }
}

export function startPartnerSession(token: string, picks: string[]) {
  return send<PartnerInvite>('POST', { body: { token, picks } });
}

export function joinPartnerSession({ id, invite }: PartnerInvite, token: string, picks: string[]) {
  return send<PartnerSessionStatus>('POST', { path: '/join', body: { id, invite, token, picks } });
}

export function fetchPartnerStatus(key: SessionKey) {
  return send<PartnerSessionStatus>('GET', { key });
}

export function savePartnerPicks(key: SessionKey, picks: string[], keepalive = false) {
  return send<PartnerSessionStatus>('PUT', { key, body: { picks }, keepalive });
}

export function endPartnerSession(key: SessionKey) {
  return send<{ ok: true }>('DELETE', { key });
}
