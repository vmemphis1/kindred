import type { AccountUser, PasskeySummary } from '../../src/types';
import type { PasskeyRow, SessionWithUserRow, UserRow } from '../types';
import {
  isSecureRequest,
  parseCookies,
  randomToken,
  serializeCookie,
  sha256Hex,
} from './http';

export const SESSION_COOKIE_NAME = 'kindred_session';
const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days
const SESSION_TTL_MS = SESSION_TTL_SECONDS * 1000;
const SESSION_REFRESH_THRESHOLD_MS = 15 * 24 * 60 * 60 * 1000;

export interface ActiveSession {
  sessionId: string;
  user: UserRow;
}

export async function createSession(
  db: D1Database,
  userId: string,
  request: Request,
): Promise<{ sessionCookie: string }> {
  const rawToken = randomToken(32);
  const sessionId = await sha256Hex(rawToken);
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;

  await db
    .prepare('INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
    .bind(sessionId, userId, expiresAt, now)
    .run();

  return {
    sessionCookie: serializeCookie(SESSION_COOKIE_NAME, rawToken, {
      maxAge: SESSION_TTL_SECONDS,
      secure: isSecureRequest(request),
      httpOnly: true,
      sameSite: 'Lax',
    }),
  };
}

export function clearSessionCookie(request: Request): string {
  return serializeCookie(SESSION_COOKIE_NAME, '', {
    maxAge: 0,
    secure: isSecureRequest(request),
    httpOnly: true,
    sameSite: 'Lax',
  });
}

export async function getActiveSession(
  db: D1Database,
  request: Request,
  ctx: ExecutionContext,
): Promise<ActiveSession | null> {
  const cookies = parseCookies(request);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken || rawToken.length < 20) return null;

  const sessionId = await sha256Hex(rawToken);
  const row = await db
    .prepare(
      `SELECT
         s.id AS session_id,
         s.expires_at,
         u.id AS user_id,
         u.display_name,
         u.email,
         u.google_sub,
         u.created_at AS user_created_at,
         u.updated_at AS user_updated_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.id = ?`,
    )
    .bind(sessionId)
    .first<SessionWithUserRow>();

  if (!row) return null;

  const now = Date.now();
  if (row.expires_at <= now) {
    ctx.waitUntil(
      db
        .prepare('DELETE FROM sessions WHERE id = ?')
        .bind(sessionId)
        .run()
        .catch(() => undefined),
    );
    return null;
  }

  // Sliding 30-day session extension when past the halfway mark
  if (row.expires_at - now < SESSION_REFRESH_THRESHOLD_MS) {
    ctx.waitUntil(
      db
        .prepare('UPDATE sessions SET expires_at = ? WHERE id = ?')
        .bind(now + SESSION_TTL_MS, sessionId)
        .run()
        .catch(() => undefined),
    );
  }

  return {
    sessionId: row.session_id,
    user: {
      id: row.user_id,
      display_name: row.display_name,
      email: row.email,
      google_sub: row.google_sub,
      created_at: row.user_created_at,
      updated_at: row.user_updated_at,
    },
  };
}

export async function deleteSession(db: D1Database, request: Request): Promise<void> {
  const cookies = parseCookies(request);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) return;
  const sessionId = await sha256Hex(rawToken);
  await db.prepare('DELETE FROM sessions WHERE id = ?').bind(sessionId).run();
}

export async function loadAccountUser(db: D1Database, user: UserRow): Promise<AccountUser> {
  const { results } = await db
    .prepare(
      `SELECT id, user_id, public_key, counter, transports, device_type, backed_up, label, created_at, last_used_at
       FROM passkeys
       WHERE user_id = ?
       ORDER BY created_at DESC`,
    )
    .bind(user.id)
    .all<PasskeyRow>();

  const passkeys: PasskeySummary[] = (results ?? []).map((row) => ({
    id: row.id,
    label: row.label,
    deviceType: row.device_type,
    backedUp: Boolean(row.backed_up),
    createdAt: row.created_at,
    lastUsedAt: row.last_used_at,
  }));

  return {
    id: user.id,
    displayName: user.display_name,
    email: user.email,
    hasGoogle: Boolean(user.google_sub),
    passkeys,
    createdAt: user.created_at,
  };
}

export function scheduleAuthCleanup(db: D1Database, ctx: ExecutionContext): void {
  const now = Date.now();
  ctx.waitUntil(
    db
      .batch([
        db.prepare('DELETE FROM auth_challenges WHERE expires_at <= ?').bind(now),
        db.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now),
      ])
      .catch(() => undefined),
  );
}
