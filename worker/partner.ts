import { NAMES_BY_ID } from '../src/data/names';
import type { PartnerSessionStatus } from '../src/types';
import { PARTNER_SESSION_FORMAT } from '../src/utils/state';
import {
  errorResponse,
  jsonResponse,
  networkGroup,
  randomHex,
  readJsonBody,
  sha256Hex,
  verifySameOrigin,
} from './auth/http';
import type { PartnerSessionRow, WorkerEnv } from './types';

// A session ends by itself once nobody has used it for a while. Using it in its second half renews it.
const SESSION_TTL_MS = 180 * 24 * 60 * 60 * 1000;
const SESSION_RENEW_THRESHOLD_MS = SESSION_TTL_MS / 2;

const CREDENTIALS_PATTERN = /^Bearer ([0-9a-f]{24})\.([0-9a-f]{64})$/;

interface OpenSession {
  id: string;
  isHost: boolean;
  row: PartnerSessionRow;
}

/**
 * Blind shortlist sessions. Two people each send in their own picks, and each is told only the names that
 * both have picked. The partner's other picks must never leave this file, and neither may anything that
 * hints at them, such as how many there are or when they were made.
 */
export async function handlePartnerSessionRequest(
  request: Request,
  env: WorkerEnv,
  ctx: ExecutionContext,
): Promise<Response> {
  const { pathname } = new URL(request.url);
  const isJoin = pathname === '/api/partner-session/join';
  if (!isJoin && pathname !== '/api/partner-session') {
    return errorResponse(404, 'Not found');
  }
  if (!env.DB) {
    return errorResponse(503, 'Blind sessions are not available on this server');
  }

  const { method } = request;
  if (method !== 'GET') {
    if (!verifySameOrigin(request)) {
      return errorResponse(403, 'Invalid request origin');
    }
    // Anyone can start a session without signing in, so keep a script from using up the database's daily
    // write allowance.
    if (env.PARTNER_LIMITER) {
      const address = request.headers.get('CF-Connecting-IP') ?? 'unknown';
      const { success } = await env.PARTNER_LIMITER.limit({ key: networkGroup(address) });
      if (!success) {
        return jsonResponse({ error: 'Too many changes at once. Please try again in a minute.' }, 429, {
          'Retry-After': '60',
        });
      }
    }
  }

  try {
    if (isJoin) {
      return method === 'POST'
        ? await joinSession(request, env.DB)
        : errorResponse(405, 'Method not allowed');
    }
    switch (method) {
      case 'POST':
        return await startSession(request, env.DB, ctx);
      case 'GET':
        return await readStatus(request, env.DB, ctx);
      case 'PUT':
        return await savePicks(request, env.DB, ctx);
      case 'DELETE':
        return await endSession(request, env.DB);
      default:
        return errorResponse(405, 'Method not allowed');
    }
  } catch (error) {
    console.error('Partner session request failed:', error instanceof Error ? error.message : error);
    return errorResponse(503, 'Blind sessions are unavailable right now. Please try again.');
  }
}

async function startSession(request: Request, db: D1Database, ctx: ExecutionContext): Promise<Response> {
  const body = await readJsonBody<{ token?: unknown; picks?: unknown } | null>(request);
  if (!body.ok) return body.response;

  const token = matching(PARTNER_SESSION_FORMAT.token, body.data?.token);
  const picks = cleanPicks(body.data?.picks);
  if (!token || !picks) return errorResponse(400, 'Invalid session details');

  const id = randomHex(12);
  const invite = randomHex(16);
  const now = Date.now();
  await db
    .prepare(
      `INSERT INTO partner_sessions (id, invite_hash, host_token_hash, host_picks, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .bind(id, await sha256Hex(invite), await sha256Hex(token), JSON.stringify(picks), now, now + SESSION_TTL_MS)
    .run();

  ctx.waitUntil(
    db
      .prepare('DELETE FROM partner_sessions WHERE expires_at <= ?')
      .bind(now)
      .run()
      .catch(() => undefined),
  );

  return jsonResponse({ id, invite }, 201);
}

async function joinSession(request: Request, db: D1Database): Promise<Response> {
  const body = await readJsonBody<{
    id?: unknown;
    invite?: unknown;
    token?: unknown;
    picks?: unknown;
  } | null>(request);
  if (!body.ok) return body.response;

  const id = matching(PARTNER_SESSION_FORMAT.id, body.data?.id);
  const invite = matching(PARTNER_SESSION_FORMAT.invite, body.data?.invite);
  const token = matching(PARTNER_SESSION_FORMAT.token, body.data?.token);
  const picks = cleanPicks(body.data?.picks);
  if (!id || !invite || !token || !picks) return errorResponse(400, 'Invalid invite');

  const inviteHash = await sha256Hex(invite);
  const now = Date.now();

  // An invite lets in one person. Checking that and taking the place is a single statement, so two people
  // who open the same link at the same moment cannot both get in. The person who did get in may repeat the
  // request, in case the first answer never reached them.
  const joined = await db
    .prepare(
      `UPDATE partner_sessions
       SET guest_token_hash = ?1, guest_picks = ?2, expires_at = ?3
       WHERE id = ?4 AND invite_hash = ?5 AND expires_at > ?6
         AND (guest_token_hash IS NULL OR guest_token_hash = ?1)
       RETURNING host_picks`,
    )
    .bind(await sha256Hex(token), JSON.stringify(picks), now + SESSION_TTL_MS, id, inviteHash, now)
    .first<Pick<PartnerSessionRow, 'host_picks'>>();
  if (joined) return statusResponse(true, picks, joined.host_picks);

  const taken = await db
    .prepare('SELECT 1 FROM partner_sessions WHERE id = ? AND invite_hash = ? AND expires_at > ?')
    .bind(id, inviteHash, now)
    .first();
  return taken
    ? errorResponse(409, 'This invite has already been used. Ask your partner for a new one.')
    : sessionEnded('This invite is no longer active. Ask your partner for a new one.');
}

async function readStatus(request: Request, db: D1Database, ctx: ExecutionContext): Promise<Response> {
  const session = await openSession(request, db);
  if (session instanceof Response) return session;

  renewIfNeeded(session, db, ctx);
  const { isHost, row } = session;
  return statusResponse(
    row.guest_token_hash !== null,
    parsePicks(isHost ? row.host_picks : row.guest_picks),
    isHost ? row.guest_picks : row.host_picks,
  );
}

async function savePicks(request: Request, db: D1Database, ctx: ExecutionContext): Promise<Response> {
  const session = await openSession(request, db);
  if (session instanceof Response) return session;

  const body = await readJsonBody<{ picks?: unknown } | null>(request);
  if (!body.ok) return body.response;
  const picks = cleanPicks(body.data?.picks);
  if (!picks) return errorResponse(400, 'Invalid picks');

  renewIfNeeded(session, db, ctx);
  const { id, isHost, row } = session;
  const serialized = JSON.stringify(picks);
  const ownColumn = isHost ? 'host_picks' : 'guest_picks';
  const partnerColumn = isHost ? 'guest_picks' : 'host_picks';

  // The app sends its list every time it opens, and it is usually the same as last time.
  if (serialized === row[ownColumn]) {
    return statusResponse(row.guest_token_hash !== null, picks, row[partnerColumn]);
  }

  // Read the partner's side in the same statement as the save. When both people pick the same name at the
  // same moment, whoever is saved second is then sure to be told about the match.
  const saved = await db
    .prepare(
      `UPDATE partner_sessions SET ${ownColumn} = ? WHERE id = ?
       RETURNING guest_token_hash, ${partnerColumn} AS partner_picks`,
    )
    .bind(serialized, id)
    .first<{ guest_token_hash: string | null; partner_picks: string }>();
  return saved
    ? statusResponse(saved.guest_token_hash !== null, picks, saved.partner_picks)
    : sessionEnded();
}

async function endSession(request: Request, db: D1Database): Promise<Response> {
  const session = await openSession(request, db);
  if (session instanceof Response) return session;

  // Either person can end it. Both lists are deleted with it.
  await db.prepare('DELETE FROM partner_sessions WHERE id = ?').bind(session.id).run();
  return jsonResponse({ ok: true });
}

/** Finds the session named in the Authorization header, if its key belongs to one of the two people in it. */
async function openSession(request: Request, db: D1Database): Promise<OpenSession | Response> {
  const credentials = CREDENTIALS_PATTERN.exec(request.headers.get('Authorization') ?? '');
  if (!credentials) return errorResponse(401, 'Missing session key');

  const [, id, token] = credentials;
  const tokenHash = await sha256Hex(token);
  const row = await db
    .prepare(
      `SELECT host_token_hash, guest_token_hash, host_picks, guest_picks, expires_at
       FROM partner_sessions
       WHERE id = ?1 AND expires_at > ?2 AND (host_token_hash = ?3 OR guest_token_hash = ?3)`,
    )
    .bind(id, Date.now(), tokenHash)
    .first<PartnerSessionRow>();
  if (!row) return sessionEnded();

  return { id, isHost: row.host_token_hash === tokenHash, row };
}

function renewIfNeeded({ id, row }: OpenSession, db: D1Database, ctx: ExecutionContext): void {
  const now = Date.now();
  if (row.expires_at - now >= SESSION_RENEW_THRESHOLD_MS) return;
  ctx.waitUntil(
    db
      .prepare('UPDATE partner_sessions SET expires_at = ? WHERE id = ?')
      .bind(now + SESSION_TTL_MS, id)
      .run()
      .catch(() => undefined),
  );
}

/** The only place that sees both lists, and the only answer that is made from them. */
function statusResponse(partnerJoined: boolean, ownPicks: string[], partnerPicksJson: string): Response {
  const partnerPicks = new Set(parsePicks(partnerPicksJson));
  const status: PartnerSessionStatus = {
    partnerJoined,
    // Picks are stored in alphabetical order, so this does not show the order the partner chose them in.
    matches: ownPicks.filter((id) => partnerPicks.has(id)),
  };
  return jsonResponse(status);
}

/** The app drops its side of the session when it sees this code, and only then. */
function sessionEnded(message = 'This session has ended'): Response {
  return errorResponse(410, message, { code: 'session_ended' });
}

function cleanPicks(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const known = value.filter((id): id is string => typeof id === 'string' && NAMES_BY_ID.has(id));
  return Array.from(new Set(known)).sort();
}

function parsePicks(json: string): string[] {
  return JSON.parse(json) as string[];
}

function matching(pattern: RegExp, value: unknown): string | null {
  return typeof value === 'string' && pattern.test(value) ? value : null;
}
