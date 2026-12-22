import { useEffect, useState } from 'react';
import {
  Check,
  Cloud,
  CloudOff,
  KeyRound,
  LoaderCircle,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import type { AccountUser, SyncStatus } from '../types';
import { BrandMark } from './BrandMark';

interface AccountModalProps {
  isOpen: boolean;
  user: AccountUser | null;
  accountsEnabled: boolean;
  googleEnabled: boolean;
  passkeySupported: boolean;
  syncStatus: SyncStatus;
  lastSyncedAt: number | null;
  onClose: () => void;
  onSignInWithGoogle: () => void;
  onLinkGoogle: () => void;
  onSignInWithPasskey: () => Promise<{ ok: boolean; error?: string }>;
  onRegisterPasskey: (opts?: {
    displayName?: string;
    label?: string;
  }) => Promise<{ ok: boolean; isNewAccount?: boolean; error?: string }>;
  onDeletePasskey: (id: string) => Promise<{ ok: boolean; error?: string }>;
  onUpdateDisplayName: (name: string) => Promise<{ ok: boolean; error?: string }>;
  onSyncNow: () => Promise<boolean>;
  onSignOut: () => Promise<void>;
  onDeleteAccount: () => Promise<{ ok: boolean; error?: string }>;
  onNotify: (msg: string) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'K';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatDate(ts: number | null): string {
  if (!ts) return 'Never';
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return 'Recently';
  }
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 shrink-0">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export function AccountModal({
  isOpen,
  user,
  accountsEnabled,
  googleEnabled,
  passkeySupported,
  syncStatus,
  lastSyncedAt,
  onClose,
  onSignInWithGoogle,
  onLinkGoogle,
  onSignInWithPasskey,
  onRegisterPasskey,
  onDeletePasskey,
  onUpdateDisplayName,
  onSyncNow,
  onSignOut,
  onDeleteAccount,
  onNotify,
}: AccountModalProps) {
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showCreatePasskey, setShowCreatePasskey] = useState(false);
  const [newDisplayName, setNewDisplayName] = useState('');
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { mounted, visible } = useAnimatedPresence(isOpen, 220);

  useEffect(() => {
    if (!mounted) {
      setError(null);
      setShowCreatePasskey(false);
      setEditingName(false);
      setConfirmDelete(false);
    }
  }, [mounted]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!mounted) return null;

  const handlePasskeySignIn = async () => {
    setError(null);
    setBusyAction('passkey-login');
    const result = await onSignInWithPasskey();
    setBusyAction(null);
    if (result.ok) {
      onNotify('Signed in with Passkey — syncing your names');
      onClose();
    } else if (result.error) {
      setError(result.error);
    }
  };

  const handlePasskeyCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusyAction('passkey-register');
    const result = await onRegisterPasskey({ displayName: newDisplayName.trim() || undefined });
    setBusyAction(null);
    if (result.ok) {
      setNewDisplayName('');
      setShowCreatePasskey(false);
      onNotify('Passkey account created — your names are syncing!');
      onClose();
    } else if (result.error) {
      setError(result.error);
    }
  };

  const handleAddPasskey = async () => {
    setError(null);
    setBusyAction('add-passkey');
    const result = await onRegisterPasskey();
    setBusyAction(null);
    if (result.ok) {
      onNotify('Added passkey for this device');
    } else if (result.error) {
      setError(result.error);
    }
  };

  const handleDeletePasskey = async (id: string) => {
    setError(null);
    setBusyAction(`del-${id}`);
    const result = await onDeletePasskey(id);
    setBusyAction(null);
    if (result.ok) {
      onNotify('Passkey removed');
    } else if (result.error) {
      setError(result.error);
    }
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameDraft.trim()) return;
    setError(null);
    setBusyAction('save-name');
    const result = await onUpdateDisplayName(nameDraft.trim());
    setBusyAction(null);
    if (result.ok) {
      setEditingName(false);
      onNotify('Display name updated');
    } else if (result.error) {
      setError(result.error);
    }
  };

  const handleSignOut = async () => {
    setError(null);
    setBusyAction('signout');
    await onSignOut();
    setBusyAction(null);
    onNotify('Signed out');
    onClose();
  };

  const handleDeleteAccount = async () => {
    setError(null);
    setBusyAction('delete-account');
    const result = await onDeleteAccount();
    setBusyAction(null);
    if (result.ok) {
      onNotify('Account deleted');
      onClose();
    } else if (result.error) {
      setError(result.error);
    }
  };

  const canRemovePasskey = user ? user.hasGoogle || user.passkeys.length > 1 : false;

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 transition-opacity duration-200 ease-out dark:bg-black/65 ${
        visible ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
    >
      <button
        type="button"
        aria-label="Close account modal"
        onClick={onClose}
        className="fixed inset-0 cursor-default"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-modal-title"
        className={`relative z-10 max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-[28px] border border-line bg-canvas p-6 paper-card transition-all sm:p-7 ${
          visible
            ? 'translate-y-0 scale-100 opacity-100 duration-260 ease-[cubic-bezier(0.22,1,0.36,1)]'
            : 'translate-y-2 scale-97 opacity-0 duration-180 ease-in'
        }`}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close account dialog"
          className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-full border border-line bg-surface text-ink-secondary transition-colors duration-150 hover:border-line-strong hover:text-ink cursor-pointer"
        >
          <X className="h-4 w-4" strokeWidth={1.85} />
        </button>

        {!user ? (
          <div>
            <div className="text-center">
              <BrandMark className="mx-auto h-8 w-8 text-rose" />
              <h2
                id="account-modal-title"
                className="mt-3 font-serif text-[26px] font-normal tracking-[-0.02em] text-ink"
              >
                Sync across devices
              </h2>
            </div>

            {!accountsEnabled ? (
              <div className="mt-5 rounded-2xl border border-line bg-surface p-4 text-center text-xs leading-relaxed text-ink-secondary">
                Cloud accounts require the Kindred Worker with Cloudflare D1 enabled. Your names are
                still saved locally in this browser.
              </div>
            ) : (
              <div className="mt-5 space-y-2.5">
                {googleEnabled && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={onSignInWithGoogle}
                    className="flex w-full items-center justify-center gap-2.5 rounded-full border border-line bg-surface px-4 py-3 text-sm font-medium text-ink transition-colors hover:border-line-strong disabled:opacity-50 cursor-pointer"
                  >
                    <GoogleIcon />
                    Continue with Google
                  </button>
                )}

                {passkeySupported && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={handlePasskeySignIn}
                    className="flex w-full items-center justify-center gap-2 rounded-full bg-sage-fill px-4 py-3 text-sm font-medium text-on-accent transition-colors hover:bg-sage-hover disabled:opacity-50 cursor-pointer"
                  >
                    {busyAction === 'passkey-login' ? (
                      <LoaderCircle className="h-4 w-4 animate-spin" />
                    ) : (
                      <KeyRound className="h-4 w-4" strokeWidth={1.85} />
                    )}
                    Sign in with Passkey
                  </button>
                )}

                {passkeySupported && (
                  <div className="pt-1.5">
                    {!showCreatePasskey ? (
                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setShowCreatePasskey(true);
                        }}
                        className="flex w-full items-center justify-center gap-1.5 rounded-full border border-dashed border-line-strong bg-transparent px-3 py-2.5 text-xs font-medium text-ink-secondary transition-colors hover:border-sage/50 hover:text-ink cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Create an account
                      </button>
                    ) : (
                      <form
                        onSubmit={handlePasskeyCreateAccount}
                        className="animate-pop-in rounded-2xl border border-line bg-surface p-3.5"
                      >
                        <label
                          htmlFor="passkey-display-name"
                          className="block text-xs font-medium text-ink"
                        >
                          Create an account using a Passkey
                        </label>
                        <div className="mt-2.5 flex gap-2">
                          <input
                            id="passkey-display-name"
                            type="text"
                            autoFocus
                            value={newDisplayName}
                            onChange={(e) => setNewDisplayName(e.target.value)}
                            placeholder="Your name (optional)"
                            maxLength={40}
                            className="min-w-0 flex-1 rounded-full border border-line bg-canvas px-3.5 py-2 text-xs text-ink placeholder:text-ink-muted focus:border-sage focus:outline-none"
                          />
                          <button
                            type="submit"
                            disabled={busyAction !== null}
                            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-sage-fill px-4 py-2 text-xs font-medium text-on-accent transition-colors hover:bg-sage-hover disabled:opacity-50 cursor-pointer"
                          >
                            {busyAction === 'passkey-register' && (
                              <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                            )}
                            Create
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}

                {!passkeySupported && !googleEnabled && (
                  <p className="text-center text-xs text-ink-secondary">
                    Passkeys are not supported in this browser and Google sign-in is not configured
                    yet.
                  </p>
                )}
              </div>
            )}

            {error && (
              <p
                role="alert"
                className="animate-pop-in mt-3 rounded-xl border border-rose/30 bg-rose-soft px-3 py-2 text-xs font-medium text-rose"
              >
                {error}
              </p>
            )}
          </div>
        ) : (
          <div>
            <div className="flex items-center gap-3 pr-8">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sage-fill font-serif text-base font-medium text-on-accent">
                {getInitials(user.displayName)}
              </div>
              <div className="min-w-0 flex-1">
                {editingName ? (
                  <form onSubmit={handleSaveName} className="animate-pop-in flex items-center gap-1.5">
                    <input
                      type="text"
                      autoFocus
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      maxLength={40}
                      className="min-w-0 flex-1 rounded-full border border-line bg-surface px-3 py-1 text-sm font-medium text-ink focus:border-sage focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busyAction !== null}
                      className="rounded-full bg-sage-fill px-3 py-1 text-xs font-medium text-on-accent hover:bg-sage-hover cursor-pointer"
                    >
                      Save
                    </button>
                  </form>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <h2
                      id="account-modal-title"
                      className="truncate font-serif text-xl font-normal text-ink"
                    >
                      {user.displayName}
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setNameDraft(user.displayName);
                        setEditingName(true);
                      }}
                      aria-label="Edit display name"
                      className="text-ink-muted hover:text-ink cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" strokeWidth={1.8} />
                    </button>
                  </div>
                )}
                <p className="truncate text-xs text-ink-secondary">
                  {user.email ?? 'Passkey account'}
                </p>
              </div>
            </div>

            {/* Cloud Sync Status */}
            <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3">
              <div className="flex items-center gap-2.5">
                {syncStatus === 'syncing' ? (
                  <LoaderCircle className="h-4 w-4 animate-spin text-brass" />
                ) : syncStatus === 'offline' || syncStatus === 'error' ? (
                  <CloudOff className="h-4 w-4 text-rose" />
                ) : (
                  <Cloud className="h-4 w-4 text-sage" />
                )}
                <div>
                  <p className="text-xs font-medium text-ink">
                    {syncStatus === 'syncing'
                      ? 'Syncing changes…'
                      : syncStatus === 'offline'
                        ? 'Offline — saved locally'
                        : syncStatus === 'error'
                          ? 'Sync paused — will retry'
                          : 'Cloud sync active'}
                  </p>
                  <p className="text-[11px] text-ink-secondary">
                    {lastSyncedAt ? `Last synced ${formatDate(lastSyncedAt)}` : 'Up to date'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={syncStatus === 'syncing'}
                onClick={() => void onSyncNow()}
                className="inline-flex items-center gap-1 rounded-full border border-line bg-canvas px-3 py-1 text-[11px] font-medium text-ink-secondary transition-colors hover:border-line-strong hover:text-ink disabled:opacity-45 cursor-pointer"
              >
                <RefreshCw className={`h-3 w-3 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                Sync
              </button>
            </div>

            {/* Sign-in Methods */}
            <div className="mt-5 space-y-3">
              <h3 className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.08em] text-ink-muted uppercase">
                <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.8} />
                Sign-in Methods
              </h3>

              {(user.hasGoogle || googleEnabled) && (
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-line bg-surface px-3.5 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <GoogleIcon />
                    <div>
                      <p className="text-xs font-medium text-ink">Google</p>
                      <p className="text-[11px] text-ink-secondary">
                        {user.hasGoogle ? (user.email ?? 'Connected') : 'Add Google as a backup login'}
                      </p>
                    </div>
                  </div>
                  {user.hasGoogle ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sage-soft px-2.5 py-0.5 text-[10px] font-semibold text-sage">
                      <Check className="h-3 w-3" />
                      Connected
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={onLinkGoogle}
                      className="rounded-full border border-line bg-canvas px-3 py-1 text-[11px] font-medium text-ink hover:border-line-strong cursor-pointer"
                    >
                      Connect
                    </button>
                  )}
                </div>
              )}

              <div className="rounded-2xl border border-line bg-surface p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <KeyRound className="h-4 w-4 text-sage" strokeWidth={1.8} />
                    <span className="text-xs font-medium text-ink">
                      Passkeys ({user.passkeys.length})
                    </span>
                  </div>
                  {passkeySupported && (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleAddPasskey}
                      className="inline-flex items-center gap-1 rounded-full bg-sage-fill px-3 py-1 text-[11px] font-medium text-on-accent hover:bg-sage-hover disabled:opacity-50 cursor-pointer"
                    >
                      {busyAction === 'add-passkey' ? (
                        <LoaderCircle className="h-3 w-3 animate-spin" />
                      ) : (
                        <Plus className="h-3 w-3" />
                      )}
                      Add Passkey
                    </button>
                  )}
                </div>

                {user.passkeys.length === 0 ? (
                  <p className="mt-2 text-[11px] text-ink-secondary">
                    Add a passkey for one-tap sign-in with Face ID, Touch ID, or iCloud Keychain.
                  </p>
                ) : (
                  <ul className="mt-2.5 divide-y divide-line">
                    {user.passkeys.map((pk) => (
                      <li
                        key={pk.id}
                        className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-medium text-ink">
                              {pk.label}
                            </span>
                            {pk.backedUp && (
                              <span className="rounded-full bg-subtle px-1.5 py-0.2 text-[9px] font-medium text-ink-secondary">
                                Synced
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-ink-muted">
                            Added {formatDate(pk.createdAt)}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={!canRemovePasskey || busyAction !== null}
                          onClick={() => void handleDeletePasskey(pk.id)}
                          title={
                            canRemovePasskey
                              ? 'Remove passkey'
                              : 'Add another passkey or connect Google before removing this one'
                          }
                          aria-label={`Remove ${pk.label} passkey`}
                          className="flex h-7 w-7 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-rose-soft hover:text-rose disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-ink-muted cursor-pointer disabled:cursor-not-allowed"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {error && (
              <p
                role="alert"
                className="animate-pop-in mt-3 rounded-xl border border-rose/30 bg-rose-soft px-3 py-2 text-xs font-medium text-rose"
              >
                {error}
              </p>
            )}

            <div className="mt-5 space-y-2 border-t border-line pt-4">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleSignOut()}
                className="flex w-full items-center justify-center gap-2 rounded-full border border-line bg-surface px-4 py-2.5 text-xs font-medium text-ink transition-colors hover:border-line-strong hover:bg-subtle disabled:opacity-50 cursor-pointer"
              >
                {busyAction === 'signout' ? (
                  <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <LogOut className="h-3.5 w-3.5" strokeWidth={1.8} />
                )}
                Sign Out
              </button>

              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="w-full py-1 text-center text-[11px] font-medium text-ink-muted hover:text-rose cursor-pointer"
                >
                  Delete account
                </button>
              ) : (
                <div className="animate-pop-in rounded-2xl border border-rose/30 bg-rose-soft p-3 text-center">
                  <p className="text-xs font-medium text-rose">
                    Permanently delete your account?
                  </p>
                  <div className="mt-2.5 flex justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void handleDeleteAccount()}
                      className="rounded-full bg-rose px-3.5 py-1.5 text-xs font-medium text-on-accent hover:bg-rose-hover disabled:opacity-50 cursor-pointer"
                    >
                      {busyAction === 'delete-account' ? 'Deleting…' : 'Confirm Delete'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
