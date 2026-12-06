import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransport,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import type { PasskeyRow, UserRow, WorkerEnv } from '../types';
import {
  base64UrlToBytes,
  bytesToBase64Url,
  errorResponse,
  inferDeviceLabel,
  jsonResponse,
  readJsonBody,
} from './http';
import {
  createSession,
  getActiveSession,
  loadAccountUser,
  scheduleAuthCleanup,
} from './session';

const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const RP_NAME = 'Kindred';

interface ChallengeRow {
  id: string;
  type: 'passkey_register' | 'passkey_login';
  challenge: string;
  user_id: string | null;
  display_name: string | null;
  expires_at: number;
}

const VALID_TRANSPORTS = new Set<AuthenticatorTransport>([
  'ble',
  'hybrid',
  'internal',
  'nfc',
  'usb',
]);

function parseTransports(raw: string): AuthenticatorTransport[] {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (t): t is AuthenticatorTransport =>
        typeof t === 'string' && VALID_TRANSPORTS.has(t as AuthenticatorTransport),
    );
  } catch {
    return [];
  }
}

function getRpConfig(request: Request, env: WorkerEnv): { rpID: string; expectedOrigin: string } {
  const url = new URL(request.url);
  return {
    rpID: env.RP_ID?.trim() || url.hostname,
    expectedOrigin: env.RP_ORIGIN?.trim() || url.origin,
  };
}

export async function handlePasskeyRegisterOptions(
  request: Request,
  env: WorkerEnv,
  ctx: ExecutionContext,
): Promise<Response> {
  if (!env.DB) return errorResponse(503, 'Accounts database is not configured');

  const parsed = await readJsonBody<{ displayName?: unknown }>(request);
  if (!parsed.ok) return parsed.response;

  const activeSession = await getActiveSession(env.DB, request, ctx);
  const { rpID } = getRpConfig(request, env);

  let targetUserId: string;
  let userName: string;
  let userDisplayName: string;
  let excludeCredentials: { id: string; transports?: AuthenticatorTransport[] }[] = [];

  if (activeSession) {
    targetUserId = activeSession.user.id;
    userDisplayName = activeSession.user.display_name;
    userName = activeSession.user.email || activeSession.user.display_name;

    const existing = await env.DB.prepare(
      'SELECT id, transports FROM passkeys WHERE user_id = ?',
    )
      .bind(targetUserId)
      .all<{ id: string; transports: string }>();

    excludeCredentials = (existing.results ?? []).map((row) => ({
      id: row.id,
      transports: parseTransports(row.transports),
    }));
  } else {
    const rawName =
      typeof parsed.data.displayName === 'string' ? parsed.data.displayName.trim() : '';
    userDisplayName = (rawName || 'Kindred Parent').slice(0, 40);
    targetUserId = crypto.randomUUID();
    userName = userDisplayName;
  }

  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID,
    userID: new TextEncoder().encode(targetUserId),
    userName,
    userDisplayName,
    attestationType: 'none',
    excludeCredentials,
    authenticatorSelection: {
      residentKey: 'required',
      userVerification: 'preferred',
    },
  });

  const challengeId = crypto.randomUUID();
  const expiresAt = Date.now() + CHALLENGE_TTL_MS;

  await env.DB.prepare(
    `INSERT INTO auth_challenges (id, type, challenge, user_id, display_name, expires_at)
     VALUES (?, 'passkey_register', ?, ?, ?, ?)`,
  )
    .bind(challengeId, options.challenge, targetUserId, userDisplayName, expiresAt)
    .run();

  scheduleAuthCleanup(env.DB, ctx);

  return jsonResponse({ challengeId, options });
}

export async function handlePasskeyRegisterVerify(
  request: Request,
  env: WorkerEnv,
  ctx: ExecutionContext,
): Promise<Response> {
  if (!env.DB) return errorResponse(503, 'Accounts database is not configured');

  const parsed = await readJsonBody<{
    challengeId?: unknown;
    response?: unknown;
    label?: unknown;
  }>(request);
  if (!parsed.ok) return parsed.response;

  const challengeId =
    typeof parsed.data.challengeId === 'string' ? parsed.data.challengeId.trim() : '';
  const response = parsed.data.response as RegistrationResponseJSON | undefined;
  if (!challengeId || !response || typeof response !== 'object') {
    return errorResponse(400, 'Missing passkey registration data');
  }

  const challengeRow = await env.DB.prepare(
    'SELECT * FROM auth_challenges WHERE id = ? AND type = ?',
  )
    .bind(challengeId, 'passkey_register')
    .first<ChallengeRow>();

  // Consume challenge immediately so it can never be replayed
  if (challengeRow) {
    await env.DB.prepare('DELETE FROM auth_challenges WHERE id = ?').bind(challengeId).run();
  }

  if (!challengeRow || challengeRow.expires_at <= Date.now() || !challengeRow.user_id) {
    return errorResponse(400, 'Passkey registration expired — please try again');
  }

  const activeSession = await getActiveSession(env.DB, request, ctx);
  const existingUser = await env.DB.prepare('SELECT * FROM users WHERE id = ?')
    .bind(challengeRow.user_id)
    .first<UserRow>();

  // If adding to an existing user, caller must own that active session
  if (existingUser && (!activeSession || activeSession.user.id !== existingUser.id)) {
    return errorResponse(401, 'Session expired — please sign in again');
  }

  const { rpID, expectedOrigin } = getRpConfig(request, env);

  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response,
      expectedChallenge: challengeRow.challenge,
      expectedOrigin,
      expectedRPID: rpID,
      requireUserVerification: false,
    });
  } catch (err) {
    console.warn('Passkey registration failed:', err instanceof Error ? err.message : err);
    return errorResponse(400, 'Could not verify passkey registration');
  }

  if (!verification.verified || !verification.registrationInfo) {
    return errorResponse(400, 'Passkey verification failed');
  }

  const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;
  const duplicate = await env.DB.prepare('SELECT id FROM passkeys WHERE id = ?')
    .bind(credential.id)
    .first<{ id: string }>();
  if (duplicate) {
    return errorResponse(409, 'This passkey is already registered');
  }

  const rawLabel = typeof parsed.data.label === 'string' ? parsed.data.label.trim() : '';
  const label = (rawLabel || inferDeviceLabel(request.headers.get('User-Agent'))).slice(0, 40);
  const publicKeyB64 = bytesToBase64Url(credential.publicKey);
  const transportsJson = JSON.stringify(credential.transports ?? []);
  const now = Date.now();

  let targetUser: UserRow;
  let extraHeaders: Record<string, string> = {};

  if (existingUser) {
    targetUser = existingUser;
    await env.DB.prepare(
      `INSERT INTO passkeys (id, user_id, public_key, counter, transports, device_type, backed_up, label, created_at, last_used_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        credential.id,
        existingUser.id,
        publicKeyB64,
        credential.counter,
        transportsJson,
        credentialDeviceType,
        credentialBackedUp ? 1 : 0,
        label,
        now,
        now,
      )
      .run();
  } else {
    const displayName = (challengeRow.display_name || 'Kindred Parent').slice(0, 40);
    targetUser = {
      id: challengeRow.user_id,
      display_name: displayName,
      email: null,
      google_sub: null,
      created_at: now,
      updated_at: now,
    };

    await env.DB.batch([
      env.DB.prepare(
        'INSERT INTO users (id, display_name, email, google_sub, created_at, updated_at) VALUES (?, ?, NULL, NULL, ?, ?)',
      ).bind(targetUser.id, displayName, now, now),
      env.DB.prepare(
        `INSERT INTO passkeys (id, user_id, public_key, counter, transports, device_type, backed_up, label, created_at, last_used_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        credential.id,
        targetUser.id,
        publicKeyB64,
        credential.counter,
        transportsJson,
        credentialDeviceType,
        credentialBackedUp ? 1 : 0,
        label,
        now,
        now,
      ),
    ]);

    const { sessionCookie } = await createSession(env.DB, targetUser.id, request);
    extraHeaders = { 'Set-Cookie': sessionCookie };
  }

  const account = await loadAccountUser(env.DB, targetUser);
  return jsonResponse({ user: account, isNewAccount: !existingUser }, 200, extraHeaders);
}

export async function handlePasskeyLoginOptions(
  request: Request,
  env: WorkerEnv,
  ctx: ExecutionContext,
): Promise<Response> {
  if (!env.DB) return errorResponse(503, 'Accounts database is not configured');

  const { rpID } = getRpConfig(request, env);
  const options = await generateAuthenticationOptions({
    rpID,
    userVerification: 'preferred',
  });

  const challengeId = crypto.randomUUID();
  const expiresAt = Date.now() + CHALLENGE_TTL_MS;

  await env.DB.prepare(
    `INSERT INTO auth_challenges (id, type, challenge, user_id, display_name, expires_at)
     VALUES (?, 'passkey_login', ?, NULL, NULL, ?)`,
  )
    .bind(challengeId, options.challenge, expiresAt)
    .run();

  scheduleAuthCleanup(env.DB, ctx);

  return jsonResponse({ challengeId, options });
}

export async function handlePasskeyLoginVerify(
  request: Request,
  env: WorkerEnv,
): Promise<Response> {
  if (!env.DB) return errorResponse(503, 'Accounts database is not configured');

  const parsed = await readJsonBody<{ challengeId?: unknown; response?: unknown }>(request);
  if (!parsed.ok) return parsed.response;

  const challengeId =
    typeof parsed.data.challengeId === 'string' ? parsed.data.challengeId.trim() : '';
  const response = parsed.data.response as AuthenticationResponseJSON | undefined;
  if (!challengeId || !response || typeof response !== 'object' || !response.id) {
    return errorResponse(400, 'Missing passkey authentication data');
  }

  const challengeRow = await env.DB.prepare(
    'SELECT * FROM auth_challenges WHERE id = ? AND type = ?',
  )
    .bind(challengeId, 'passkey_login')
    .first<ChallengeRow>();

  if (challengeRow) {
    await env.DB.prepare('DELETE FROM auth_challenges WHERE id = ?').bind(challengeId).run();
  }

  if (!challengeRow || challengeRow.expires_at <= Date.now()) {
    return errorResponse(400, 'Sign-in challenge expired — please try again');
  }

  const passkeyRow = await env.DB.prepare('SELECT * FROM passkeys WHERE id = ?')
    .bind(response.id)
    .first<PasskeyRow>();

  if (!passkeyRow) {
    return errorResponse(401, 'Passkey not recognized — try another passkey or create an account');
  }

  const user = await env.DB.prepare('SELECT * FROM users WHERE id = ?')
    .bind(passkeyRow.user_id)
    .first<UserRow>();

  if (!user) {
    return errorResponse(401, 'Account not found');
  }

  const { rpID, expectedOrigin } = getRpConfig(request, env);

  let verification;
  try {
    verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challengeRow.challenge,
      expectedOrigin,
      expectedRPID: rpID,
      requireUserVerification: false,
      credential: {
        id: passkeyRow.id,
        publicKey: base64UrlToBytes(passkeyRow.public_key),
        counter: passkeyRow.counter,
        transports: parseTransports(passkeyRow.transports),
      },
    });
  } catch (err) {
    console.warn('Passkey authentication failed:', err instanceof Error ? err.message : err);
    return errorResponse(401, 'Could not verify passkey sign-in');
  }

  if (!verification.verified) {
    return errorResponse(401, 'Passkey verification failed');
  }

  const { newCounter, credentialDeviceType, credentialBackedUp } = verification.authenticationInfo;
  const now = Date.now();

  await env.DB.prepare(
    'UPDATE passkeys SET counter = ?, device_type = ?, backed_up = ?, last_used_at = ? WHERE id = ?',
  )
    .bind(newCounter, credentialDeviceType, credentialBackedUp ? 1 : 0, now, passkeyRow.id)
    .run();

  const { sessionCookie } = await createSession(env.DB, user.id, request);
  const account = await loadAccountUser(env.DB, user);
  return jsonResponse({ user: account }, 200, { 'Set-Cookie': sessionCookie });
}

export async function handlePasskeyDelete(
  request: Request,
  env: WorkerEnv,
  ctx: ExecutionContext,
  passkeyId: string,
): Promise<Response> {
  if (!env.DB) return errorResponse(503, 'Accounts database is not configured');

  const session = await getActiveSession(env.DB, request, ctx);
  if (!session) return errorResponse(401, 'Sign in required');

  const countRow = await env.DB.prepare(
    'SELECT COUNT(*) AS count FROM passkeys WHERE user_id = ?',
  )
    .bind(session.user.id)
    .first<{ count: number }>();

  const passkeyCount = Number(countRow?.count ?? 0);
  if (!session.user.google_sub && passkeyCount <= 1) {
    return errorResponse(
      400,
      'Add another passkey or connect Google before removing your only sign-in method',
    );
  }

  const deleted = await env.DB.prepare('DELETE FROM passkeys WHERE id = ? AND user_id = ?')
    .bind(passkeyId, session.user.id)
    .run();

  if (!deleted.meta.changes) {
    return errorResponse(404, 'Passkey not found');
  }

  const account = await loadAccountUser(env.DB, session.user);
  return jsonResponse({ user: account });
}
