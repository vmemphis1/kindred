import type { UserRow, WorkerEnv } from '../types';
import {
  isSecureRequest,
  parseCookies,
  randomToken,
  serializeCookie,
  sha256Base64Url,
  timingSafeEqual,
} from './http';
import { createSession, getActiveSession, scheduleAuthCleanup } from './session';

const OAUTH_COOKIE_NAME = 'kindred_oauth_state';
const OAUTH_COOKIE_TTL_SECONDS = 10 * 60;

interface OAuthStatePayload {
  state: string;
  codeVerifier: string;
  mode: 'signin' | 'link';
}

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
}

interface GoogleUserInfo {
  sub?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
}

export function isGoogleConfigured(env: WorkerEnv): boolean {
  return Boolean(env.GOOGLE_CLIENT_ID?.trim() && env.GOOGLE_CLIENT_SECRET?.trim());
}

function redirectHome(
  request: Request,
  query: Record<string, string>,
  extraCookies: string[] = [],
): Response {
  const url = new URL(request.url);
  const target = new URL('/', url.origin);
  for (const [k, v] of Object.entries(query)) {
    target.searchParams.set(k, v);
  }
  const headers = new Headers({
    Location: target.toString(),
    'Cache-Control': 'no-store',
  });
  for (const cookie of extraCookies) {
    headers.append('Set-Cookie', cookie);
  }
  return new Response(null, { status: 302, headers });
}

function clearOAuthCookie(request: Request): string {
  return serializeCookie(OAUTH_COOKIE_NAME, '', {
    maxAge: 0,
    secure: isSecureRequest(request),
    httpOnly: true,
    sameSite: 'Lax',
  });
}

export async function handleGoogleStart(
  request: Request,
  env: WorkerEnv,
  ctx: ExecutionContext,
): Promise<Response> {
  if (!env.DB || !isGoogleConfigured(env)) {
    return redirectHome(request, { auth_error: 'google_unavailable' });
  }

  const url = new URL(request.url);
  const requestedMode = url.searchParams.get('mode') === 'link' ? 'link' : 'signin';
  const session = requestedMode === 'link' ? await getActiveSession(env.DB, request, ctx) : null;
  const mode: 'signin' | 'link' = requestedMode === 'link' && session ? 'link' : 'signin';

  const state = randomToken(24);
  const codeVerifier = randomToken(32);
  const codeChallenge = await sha256Base64Url(codeVerifier);

  const callbackUrl = `${env.RP_ORIGIN ?? url.origin}/api/auth/google/callback`;
  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', env.GOOGLE_CLIENT_ID!.trim());
  authUrl.searchParams.set('redirect_uri', callbackUrl);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', 'openid email profile');
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('code_challenge', codeChallenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');
  authUrl.searchParams.set('prompt', 'select_account');

  const payload: OAuthStatePayload = { state, codeVerifier, mode };
  const oauthCookie = serializeCookie(OAUTH_COOKIE_NAME, JSON.stringify(payload), {
    maxAge: OAUTH_COOKIE_TTL_SECONDS,
    secure: isSecureRequest(request),
    httpOnly: true,
    sameSite: 'Lax',
  });

  const headers = new Headers({
    Location: authUrl.toString(),
    'Cache-Control': 'no-store',
  });
  headers.append('Set-Cookie', oauthCookie);
  return new Response(null, { status: 302, headers });
}

export async function handleGoogleCallback(
  request: Request,
  env: WorkerEnv,
  ctx: ExecutionContext,
): Promise<Response> {
  const clearOAuth = clearOAuthCookie(request);

  if (!env.DB || !isGoogleConfigured(env)) {
    return redirectHome(request, { auth_error: 'google_unavailable' }, [clearOAuth]);
  }

  const url = new URL(request.url);
  if (url.searchParams.get('error')) {
    return redirectHome(request, { auth_error: 'google_cancelled' }, [clearOAuth]);
  }

  const code = url.searchParams.get('code');
  const returnedState = url.searchParams.get('state');
  if (!code || !returnedState) {
    return redirectHome(request, { auth_error: 'google_invalid_request' }, [clearOAuth]);
  }

  const cookies = parseCookies(request);
  const rawCookie = cookies[OAUTH_COOKIE_NAME];
  if (!rawCookie) {
    return redirectHome(request, { auth_error: 'google_state_expired' }, [clearOAuth]);
  }

  let stored: OAuthStatePayload;
  try {
    stored = JSON.parse(rawCookie) as OAuthStatePayload;
  } catch {
    return redirectHome(request, { auth_error: 'google_state_expired' }, [clearOAuth]);
  }

  if (
    !stored.state ||
    !stored.codeVerifier ||
    !(await timingSafeEqual(stored.state, returnedState))
  ) {
    return redirectHome(request, { auth_error: 'google_state_mismatch' }, [clearOAuth]);
  }

  const callbackUrl = `${env.RP_ORIGIN ?? url.origin}/api/auth/google/callback`;
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID!.trim(),
      client_secret: env.GOOGLE_CLIENT_SECRET!.trim(),
      redirect_uri: callbackUrl,
      grant_type: 'authorization_code',
      code_verifier: stored.codeVerifier,
    }),
  });

  if (!tokenRes.ok) {
    return redirectHome(request, { auth_error: 'google_token_failed' }, [clearOAuth]);
  }

  const tokenData = (await tokenRes.json()) as GoogleTokenResponse;
  if (!tokenData.access_token) {
    return redirectHome(request, { auth_error: 'google_token_failed' }, [clearOAuth]);
  }

  const userInfoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });
  if (!userInfoRes.ok) {
    return redirectHome(request, { auth_error: 'google_profile_failed' }, [clearOAuth]);
  }

  const profile = (await userInfoRes.json()) as GoogleUserInfo;
  if (!profile.sub) {
    return redirectHome(request, { auth_error: 'google_profile_failed' }, [clearOAuth]);
  }

  const googleSub = profile.sub;
  const verifiedEmail =
    profile.email && profile.email_verified ? profile.email.trim().toLowerCase() : null;
  const displayName = (
    profile.name?.trim() ||
    verifiedEmail?.split('@')[0] ||
    'Kindred Parent'
  ).slice(0, 40);
  const now = Date.now();

  scheduleAuthCleanup(env.DB, ctx);

  // Mode 1: Link Google to an already signed-in account
  if (stored.mode === 'link') {
    const activeSession = await getActiveSession(env.DB, request, ctx);
    if (!activeSession) {
      return redirectHome(request, { auth_error: 'session_expired' }, [clearOAuth]);
    }

    const existingGoogleUser = await env.DB.prepare(
      'SELECT id FROM users WHERE google_sub = ?',
    )
      .bind(googleSub)
      .first<{ id: string }>();

    if (existingGoogleUser && existingGoogleUser.id !== activeSession.user.id) {
      return redirectHome(request, { auth_error: 'google_already_linked' }, [clearOAuth]);
    }

    if (verifiedEmail) {
      const existingEmailUser = await env.DB.prepare('SELECT id FROM users WHERE email = ?')
        .bind(verifiedEmail)
        .first<{ id: string }>();
      if (existingEmailUser && existingEmailUser.id !== activeSession.user.id) {
        return redirectHome(request, { auth_error: 'google_already_linked' }, [clearOAuth]);
      }
    }

    await env.DB.prepare(
      'UPDATE users SET google_sub = ?, email = COALESCE(email, ?), updated_at = ? WHERE id = ?',
    )
      .bind(googleSub, verifiedEmail, now, activeSession.user.id)
      .run();

    return redirectHome(request, { auth: 'linked' }, [clearOAuth]);
  }

  // Mode 2: Sign in or create a new account
  let user = await env.DB.prepare('SELECT * FROM users WHERE google_sub = ?')
    .bind(googleSub)
    .first<UserRow>();

  if (!user && verifiedEmail) {
    user = await env.DB.prepare('SELECT * FROM users WHERE email = ?')
      .bind(verifiedEmail)
      .first<UserRow>();
    if (user) {
      await env.DB.prepare('UPDATE users SET google_sub = ?, updated_at = ? WHERE id = ?')
        .bind(googleSub, now, user.id)
        .run();
    }
  }

  if (!user) {
    const newUserId = crypto.randomUUID();
    await env.DB.prepare(
      'INSERT INTO users (id, display_name, email, google_sub, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
    )
      .bind(newUserId, displayName, verifiedEmail, googleSub, now, now)
      .run();
    user = {
      id: newUserId,
      display_name: displayName,
      email: verifiedEmail,
      google_sub: googleSub,
      created_at: now,
      updated_at: now,
    };
  } else if (verifiedEmail && !user.email) {
    await env.DB.prepare('UPDATE users SET email = ?, updated_at = ? WHERE id = ?')
      .bind(verifiedEmail, now, user.id)
      .run();
  }

  const { sessionCookie } = await createSession(env.DB, user.id, request);
  return redirectHome(request, { auth: 'signed_in' }, [clearOAuth, sessionCookie]);
}
