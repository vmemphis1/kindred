import type { WorkerEnv } from '../types';
import { handleGoogleCallback, handleGoogleStart, isGoogleConfigured } from './google';
import { errorResponse, jsonResponse, networkGroup, readJsonBody, verifySameOrigin } from './http';
import {
  handlePasskeyDelete,
  handlePasskeyLoginOptions,
  handlePasskeyLoginVerify,
  handlePasskeyRegisterOptions,
  handlePasskeyRegisterVerify,
} from './passkey';
import { clearSessionCookie, deleteSession, getActiveSession, loadAccountUser } from './session';

export async function handleAuthRequest(
  request: Request,
  env: WorkerEnv,
  ctx: ExecutionContext,
): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  // Google OAuth redirect endpoints (GET)
  if (path === '/api/auth/google/start' && method === 'GET') {
    return handleGoogleStart(request, env, ctx);
  }
  if (path === '/api/auth/google/callback' && method === 'GET') {
    return handleGoogleCallback(request, env, ctx);
  }

  // Current session & provider availability
  if (path === '/api/auth/me' && method === 'GET') {
    const accountsEnabled = Boolean(env.DB);
    const googleEnabled = accountsEnabled && isGoogleConfigured(env);

    if (!env.DB) {
      return jsonResponse({
        user: null,
        accountsEnabled: false,
        googleEnabled: false,
      });
    }

    const session = await getActiveSession(env.DB, request, ctx);
    if (!session) {
      return jsonResponse({
        user: null,
        accountsEnabled: true,
        googleEnabled,
      });
    }

    const account = await loadAccountUser(env.DB, session.user);
    return jsonResponse({
      user: account,
      accountsEnabled: true,
      googleEnabled,
    });
  }

  // All remaining auth routes mutate state — enforce same-origin CSRF protection
  if (method !== 'POST' && method !== 'PATCH' && method !== 'DELETE') {
    return errorResponse(405, 'Method not allowed');
  }
  if (!verifySameOrigin(request)) {
    return errorResponse(403, 'Invalid request origin');
  }

  // Every passkey step writes to the database, and the first steps need no sign-in, so a script could
  // otherwise use up the database's daily write allowance. Each network gets a fixed number per minute.
  if (path.startsWith('/api/auth/passkey/') && env.AUTH_LIMITER) {
    const address = request.headers.get('CF-Connecting-IP') ?? 'unknown';
    const { success } = await env.AUTH_LIMITER.limit({ key: networkGroup(address) });
    if (!success) {
      return jsonResponse({ error: 'Too many attempts. Please wait a minute and try again.' }, 429, {
        'Retry-After': '60',
      });
    }
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    if (env.DB) {
      await deleteSession(env.DB, request);
    }
    return jsonResponse({ ok: true }, 200, { 'Set-Cookie': clearSessionCookie(request) });
  }

  if (path === '/api/auth/passkey/register/options' && method === 'POST') {
    return handlePasskeyRegisterOptions(request, env, ctx);
  }
  if (path === '/api/auth/passkey/register/verify' && method === 'POST') {
    return handlePasskeyRegisterVerify(request, env, ctx);
  }
  if (path === '/api/auth/passkey/login/options' && method === 'POST') {
    return handlePasskeyLoginOptions(request, env, ctx);
  }
  if (path === '/api/auth/passkey/login/verify' && method === 'POST') {
    return handlePasskeyLoginVerify(request, env);
  }

  const passkeyPrefix = '/api/auth/passkey/';
  if (path.startsWith(passkeyPrefix) && method === 'DELETE') {
    const passkeyId = decodeURIComponent(path.slice(passkeyPrefix.length));
    if (!passkeyId) return errorResponse(400, 'Missing passkey ID');
    return handlePasskeyDelete(request, env, ctx, passkeyId);
  }

  if (path === '/api/auth/account' && method === 'PATCH') {
    if (!env.DB) return errorResponse(503, 'Accounts database is not configured');
    const session = await getActiveSession(env.DB, request, ctx);
    if (!session) return errorResponse(401, 'Sign in required');

    const parsed = await readJsonBody<{ displayName?: unknown }>(request);
    if (!parsed.ok) return parsed.response;

    const nextName =
      typeof parsed.data.displayName === 'string' ? parsed.data.displayName.trim() : '';
    if (!nextName) return errorResponse(400, 'Display name cannot be empty');

    const cleanName = nextName.slice(0, 40);
    const now = Date.now();
    await env.DB.prepare('UPDATE users SET display_name = ?, updated_at = ? WHERE id = ?')
      .bind(cleanName, now, session.user.id)
      .run();

    const account = await loadAccountUser(env.DB, {
      ...session.user,
      display_name: cleanName,
      updated_at: now,
    });
    return jsonResponse({ user: account });
  }

  if (path === '/api/auth/account' && method === 'DELETE') {
    if (!env.DB) return errorResponse(503, 'Accounts database is not configured');
    const session = await getActiveSession(env.DB, request, ctx);
    if (!session) return errorResponse(401, 'Sign in required');

    const userId = session.user.id;
    await env.DB.batch([
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId),
      env.DB.prepare('DELETE FROM passkeys WHERE user_id = ?').bind(userId),
      env.DB.prepare('DELETE FROM user_state WHERE user_id = ?').bind(userId),
      env.DB.prepare('DELETE FROM auth_challenges WHERE user_id = ?').bind(userId),
      env.DB.prepare('DELETE FROM users WHERE id = ?').bind(userId),
    ]);

    return jsonResponse({ ok: true }, 200, { 'Set-Cookie': clearSessionCookie(request) });
  }

  return errorResponse(404, 'Not found');
}
