import { useCallback, useEffect, useState } from 'react';
import {
  browserSupportsWebAuthn,
  startAuthentication,
  startRegistration,
  WebAuthnError,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser';
import type { AccountUser } from '../types';

export interface AuthNotice {
  tone: 'success' | 'error';
  message: string;
}

interface AuthMeResponse {
  user: AccountUser | null;
  accountsEnabled: boolean;
  googleEnabled: boolean;
}

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  google_unavailable: 'Google sign-in is not configured on this server yet.',
  google_cancelled: 'Google sign-in was cancelled.',
  google_invalid_request: 'Google sign-in could not be completed. Please try again.',
  google_state_expired: 'Sign-in session timed out. Please try again.',
  google_state_mismatch: 'Sign-in check failed. Please try again.',
  google_token_failed: 'Could not verify with Google. Please try again.',
  google_profile_failed: 'Could not read your Google profile. Please try again.',
  google_already_linked: 'That Google account is already linked to another Kindred account.',
  session_expired: 'Please sign in again before linking Google.',
};

function friendlyPasskeyError(err: unknown, fallback: string): string {
  if (err instanceof WebAuthnError) {
    if (err.code === 'ERROR_CEREMONY_ABORTED') return 'Passkey prompt was cancelled.';
    if (err.code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED') {
      return 'This device already has a passkey for your account.';
    }
    if (err.code === 'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY' && err.cause instanceof Error) {
      if (err.cause.name === 'NotAllowedError') return 'Passkey prompt was cancelled.';
    }
  }
  if (err instanceof DOMException && err.name === 'NotAllowedError') {
    return 'Passkey prompt was cancelled.';
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

async function readErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    if (typeof data.error === 'string' && data.error.trim()) return data.error;
  } catch {
    // Ignore non-JSON error bodies
  }
  return fallback;
}

export function useAuth() {
  const [user, setUser] = useState<AccountUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [accountsEnabled, setAccountsEnabled] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [authNotice, setAuthNotice] = useState<AuthNotice | null>(null);

  const passkeySupported = typeof window !== 'undefined' && browserSupportsWebAuthn();

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me', {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!res.ok) {
        setUser(null);
        setAccountsEnabled(false);
        setGoogleEnabled(false);
        return null;
      }
      const data = (await res.json()) as AuthMeResponse;
      setUser(data.user ?? null);
      setAccountsEnabled(Boolean(data.accountsEnabled));
      setGoogleEnabled(Boolean(data.googleEnabled));
      return data.user ?? null;
    } catch {
      // Static-only / offline mode
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  // Surface OAuth redirect result once and clean query params from URL
  useEffect(() => {
    const url = new URL(window.location.href);
    const authStatus = url.searchParams.get('auth');
    const authError = url.searchParams.get('auth_error');
    if (!authStatus && !authError) return;

    if (authStatus === 'signed_in') {
      setAuthNotice({ tone: 'success', message: 'Signed in with Google — syncing your names' });
    } else if (authStatus === 'linked') {
      setAuthNotice({ tone: 'success', message: 'Google account linked!' });
    } else if (authError) {
      setAuthNotice({
        tone: 'error',
        message: AUTH_ERROR_MESSAGES[authError] ?? 'Could not complete sign-in.',
      });
    }

    url.searchParams.delete('auth');
    url.searchParams.delete('auth_error');
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
  }, []);

  const clearAuthNotice = useCallback(() => setAuthNotice(null), []);

  const signInWithGoogle = useCallback(() => {
    window.location.assign('/api/auth/google/start');
  }, []);

  const linkGoogle = useCallback(() => {
    window.location.assign('/api/auth/google/start?mode=link');
  }, []);

  const registerPasskey = useCallback(
    async (opts?: { displayName?: string; label?: string }) => {
      try {
        const optRes = await fetch('/api/auth/passkey/register/options', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ displayName: opts?.displayName }),
        });
        if (!optRes.ok) {
          return {
            ok: false as const,
            error: await readErrorMessage(optRes, 'Could not start passkey setup.'),
          };
        }

        const { challengeId, options } = (await optRes.json()) as {
          challengeId: string;
          options: PublicKeyCredentialCreationOptionsJSON;
        };

        const attestation = await startRegistration({ optionsJSON: options });

        const verifyRes = await fetch('/api/auth/passkey/register/verify', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            challengeId,
            response: attestation,
            label: opts?.label,
          }),
        });
        if (!verifyRes.ok) {
          return {
            ok: false as const,
            error: await readErrorMessage(verifyRes, 'Could not save passkey.'),
          };
        }

        const data = (await verifyRes.json()) as { user: AccountUser; isNewAccount: boolean };
        setUser(data.user);
        return { ok: true as const, user: data.user, isNewAccount: data.isNewAccount };
      } catch (err) {
        return {
          ok: false as const,
          error: friendlyPasskeyError(err, 'Could not create passkey.'),
        };
      }
    },
    [],
  );

  const signInWithPasskey = useCallback(async () => {
    try {
      const optRes = await fetch('/api/auth/passkey/login/options', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (!optRes.ok) {
        return {
          ok: false as const,
          error: await readErrorMessage(optRes, 'Could not start passkey sign-in.'),
        };
      }

      const { challengeId, options } = (await optRes.json()) as {
        challengeId: string;
        options: PublicKeyCredentialRequestOptionsJSON;
      };

      const assertion = await startAuthentication({ optionsJSON: options });

      const verifyRes = await fetch('/api/auth/passkey/login/verify', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeId, response: assertion }),
      });
      if (!verifyRes.ok) {
        return {
          ok: false as const,
          error: await readErrorMessage(verifyRes, 'Passkey sign-in failed.'),
        };
      }

      const data = (await verifyRes.json()) as { user: AccountUser };
      setUser(data.user);
      return { ok: true as const, user: data.user };
    } catch (err) {
      return {
        ok: false as const,
        error: friendlyPasskeyError(err, 'Could not sign in with passkey.'),
      };
    }
  }, []);

  const deletePasskey = useCallback(async (passkeyId: string) => {
    try {
      const res = await fetch(`/api/auth/passkey/${encodeURIComponent(passkeyId)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      });
      if (!res.ok) {
        return {
          ok: false as const,
          error: await readErrorMessage(res, 'Could not remove passkey.'),
        };
      }
      const data = (await res.json()) as { user: AccountUser };
      setUser(data.user);
      return { ok: true as const, user: data.user };
    } catch {
      return { ok: false as const, error: 'Network error while removing passkey.' };
    }
  }, []);

  const updateDisplayName = useCallback(async (displayName: string) => {
    try {
      const res = await fetch('/api/auth/account', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName }),
      });
      if (!res.ok) {
        return {
          ok: false as const,
          error: await readErrorMessage(res, 'Could not update display name.'),
        };
      }
      const data = (await res.json()) as { user: AccountUser };
      setUser(data.user);
      return { ok: true as const, user: data.user };
    } catch {
      return { ok: false as const, error: 'Network error while updating name.' };
    }
  }, []);

  const signOut = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
      });
    } finally {
      setUser(null);
    }
  }, []);

  const deleteAccount = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/account', {
        method: 'DELETE',
        credentials: 'same-origin',
      });
      if (!res.ok) {
        return {
          ok: false as const,
          error: await readErrorMessage(res, 'Could not delete account.'),
        };
      }
      setUser(null);
      return { ok: true as const };
    } catch {
      return { ok: false as const, error: 'Network error while deleting account.' };
    }
  }, []);

  return {
    user,
    loading,
    accountsEnabled,
    googleEnabled,
    passkeySupported,
    authNotice,
    clearAuthNotice,
    refreshUser,
    signInWithGoogle,
    linkGoogle,
    registerPasskey,
    signInWithPasskey,
    deletePasskey,
    updateDisplayName,
    signOut,
    deleteAccount,
  };
}
