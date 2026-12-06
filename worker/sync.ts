import { sanitizePersistedState } from '../src/utils/state';
import { errorResponse, jsonResponse, readJsonBody, verifySameOrigin } from './auth/http';
import { getActiveSession } from './auth/session';
import type { WorkerEnv } from './types';

interface UserStateRow {
  user_id: string;
  state_json: string;
  version: number;
  updated_at: number;
}

const MAX_SYNC_BYTES = 256 * 1024;

export async function handleSyncRequest(
  request: Request,
  env: WorkerEnv,
  ctx: ExecutionContext,
): Promise<Response> {
  if (!env.DB) {
    return errorResponse(503, 'Account sync database is not configured');
  }

  if (request.method !== 'GET' && request.method !== 'PUT') {
    return errorResponse(405, 'Method not allowed');
  }

  if (request.method === 'PUT' && !verifySameOrigin(request)) {
    return errorResponse(403, 'Invalid request origin');
  }

  const session = await getActiveSession(env.DB, request, ctx);
  if (!session) {
    return errorResponse(401, 'Sign in required');
  }

  if (request.method === 'GET') {
    const row = await env.DB.prepare(
      'SELECT user_id, state_json, version, updated_at FROM user_state WHERE user_id = ?',
    )
      .bind(session.user.id)
      .first<UserStateRow>();

    if (!row) {
      return jsonResponse({ state: null, version: 0, updatedAt: null });
    }

    try {
      const parsed = sanitizePersistedState(JSON.parse(row.state_json));
      return jsonResponse({
        state: parsed,
        version: row.version,
        updatedAt: row.updated_at,
      });
    } catch {
      return jsonResponse({ state: null, version: row.version, updatedAt: row.updated_at });
    }
  }

  // PUT /api/sync
  const parsedBody = await readJsonBody<{ state?: unknown; baseVersion?: unknown }>(
    request,
    MAX_SYNC_BYTES,
  );
  if (!parsedBody.ok) return parsedBody.response;

  if (!parsedBody.data || typeof parsedBody.data.state !== 'object' || !parsedBody.data.state) {
    return errorResponse(400, 'Missing state payload');
  }

  const cleanState = sanitizePersistedState(parsedBody.data.state);
  const serialized = JSON.stringify(cleanState);
  const baseVersion =
    typeof parsedBody.data.baseVersion === 'number' &&
    Number.isInteger(parsedBody.data.baseVersion) &&
    parsedBody.data.baseVersion >= 0
      ? parsedBody.data.baseVersion
      : null;

  const now = Date.now();
  const existing = await env.DB.prepare(
    'SELECT user_id, state_json, version, updated_at FROM user_state WHERE user_id = ?',
  )
    .bind(session.user.id)
    .first<UserStateRow>();

  if (!existing) {
    try {
      await env.DB.prepare(
        'INSERT INTO user_state (user_id, state_json, version, updated_at) VALUES (?, ?, 1, ?)',
      )
        .bind(session.user.id, serialized, now)
        .run();
      return jsonResponse({ version: 1, updatedAt: now });
    } catch {
      // Concurrent first write — fetch latest and report conflict
      const latest = await env.DB.prepare(
        'SELECT user_id, state_json, version, updated_at FROM user_state WHERE user_id = ?',
      )
        .bind(session.user.id)
        .first<UserStateRow>();
      if (latest) {
        return jsonResponse(
          {
            error: 'conflict',
            state: sanitizePersistedState(JSON.parse(latest.state_json)),
            version: latest.version,
            updatedAt: latest.updated_at,
          },
          409,
        );
      }
      return errorResponse(500, 'Could not save synced state');
    }
  }

  if (baseVersion !== null && baseVersion !== existing.version) {
    return jsonResponse(
      {
        error: 'conflict',
        state: sanitizePersistedState(JSON.parse(existing.state_json)),
        version: existing.version,
        updatedAt: existing.updated_at,
      },
      409,
    );
  }

  const nextVersion = existing.version + 1;
  const update = await env.DB.prepare(
    'UPDATE user_state SET state_json = ?, version = ?, updated_at = ? WHERE user_id = ? AND version = ?',
  )
    .bind(serialized, nextVersion, now, session.user.id, existing.version)
    .run();

  if (!update.meta.changes) {
    const latest = await env.DB.prepare(
      'SELECT user_id, state_json, version, updated_at FROM user_state WHERE user_id = ?',
    )
      .bind(session.user.id)
      .first<UserStateRow>();
    if (latest) {
      return jsonResponse(
        {
          error: 'conflict',
          state: sanitizePersistedState(JSON.parse(latest.state_json)),
          version: latest.version,
          updatedAt: latest.updated_at,
        },
        409,
      );
    }
    return errorResponse(409, 'conflict');
  }

  return jsonResponse({ version: nextVersion, updatedAt: now });
}
