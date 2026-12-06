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

  useEffect(() => {
    if (!isOpen) {
      setError(null);
      setShowCreatePasskey(false);
      setEditingName(false);
      setConfirmDelete(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F1C19]/45 p-4 backdrop-blur-sm dark:bg-black/70">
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
        className="animate-float-up relative z-10 max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-[24px] sm:rounded-[28px] border border-[#E8DFD1] bg-[#FAF7F2] p-5 shadow-2xl sm:p-7 dark:border-[#362F2A] dark:bg-[#1C1816]"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close account dialog"
          className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-full border border-[#E5DCD0] bg-white text-[#5B524A] hover:text-[#1F1C19] dark:border-[#362F2A] dark:bg-[#241F1C] dark:text-[#A99E93] dark:hover:border-[#524840] dark:hover:text-[#F4EFE9] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        {!user ? (
          /* Signed-out view */
          <div>
            <div className="text-center">
              <BrandMark className="mx-auto mb-3 h-11 w-11 rounded-2xl shadow-md shadow-[#E06354]/25 dark:shadow-[#E06354]/15" />
              <h2
                id="account-modal-title"
                className="font-serif text-2xl font-semibold tracking-tight text-[#1F1C19] dark:text-[#F4EFE9]"
              >
                Sync across devices
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#6E655D] dark:text-[#A99E93]">
                Keep your shortlist, Top Picks, notes, and partner matches synced between phones and
                browsers.
              </p>
            </div>

            {!accountsEnabled ? (
              <div className="mt-5 rounded-2xl border border-[#E6DDD0] bg-white p-4 text-center text-xs text-[#6E655D] dark:border-[#362F2A] dark:bg-[#241F1C] dark:text-[#A99E93]">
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
                    className="flex w-full items-center justify-center gap-2.5 rounded-2xl border border-[#DFD5C7] bg-white px-4 py-3 text-sm font-semibold text-[#1F1C19] shadow-2xs transition-all hover:border-[#CBBDAE] hover:bg-[#FCFBF9] disabled:opacity-50 dark:border-[#362F2A] dark:bg-[#25201D] dark:text-[#F4EFE9] dark:hover:border-[#524840] dark:hover:bg-[#2D2723] cursor-pointer"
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
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#1F1C19] px-4 py-3 text-sm font-semibold text-[#FAF7F2] shadow-md transition-all hover:bg-[#332E29] disabled:opacity-50 dark:bg-[#F2EAE0] dark:text-[#1A1614] dark:hover:bg-[#E4DACD] cursor-pointer"
                  >
                    {busyAction === 'passkey-login' ? (
                      <LoaderCircle className="h-4 w-4 animate-spin" />
                    ) : (
                      <KeyRound className="h-4 w-4" />
                    )}
                    Sign in with Passkey
                  </button>
                )}

                {passkeySupported && (
                  <div className="pt-2">
                    {!showCreatePasskey ? (
                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setShowCreatePasskey(true);
                        }}
                        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#D8CCBC] bg-white/60 px-3 py-2.5 text-xs font-semibold text-[#5E544B] transition-colors hover:border-[#C2B29E] hover:text-[#1F1C19] dark:border-[#3A322C] dark:bg-[#241F1C]/60 dark:text-[#CFC5BA] dark:hover:border-[#524840] dark:hover:text-[#F4EFE9] cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        New here? Create a Passkey account
                      </button>
                    ) : (
                      <form
                        onSubmit={handlePasskeyCreateAccount}
                        className="rounded-2xl border border-[#E6DDD0] bg-white p-3.5 dark:border-[#362F2A] dark:bg-[#241F1C]"
                      >
                        <label
                          htmlFor="passkey-display-name"
                          className="block text-xs font-semibold text-[#1F1C19] dark:text-[#F4EFE9]"
                        >
                          Create a passwordless account
                        </label>
                        <p className="mt-0.5 text-[11px] text-[#7A7065] dark:text-[#A99E93]">
                          Uses Face ID, Touch ID, or your device passkey — no email needed.
                        </p>
                        <div className="mt-2.5 flex gap-2">
                          <input
                            id="passkey-display-name"
                            type="text"
                            autoFocus
                            value={newDisplayName}
                            onChange={(e) => setNewDisplayName(e.target.value)}
                            placeholder="Your name (optional)"
                            maxLength={40}
                            className="min-w-0 flex-1 rounded-xl border border-[#E3D9CB] bg-[#FAF7F2] px-3 py-2 text-xs text-[#1F1C19] placeholder:text-[#A4988C] focus:border-[#E06354] focus:outline-none dark:border-[#3A322C] dark:bg-[#191513] dark:text-[#F4EFE9] dark:placeholder:text-[#8E8378] dark:focus:border-[#F07C6E]"
                          />
                          <button
                            type="submit"
                            disabled={busyAction !== null}
                            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#E06354] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#CF5546] disabled:opacity-50 dark:hover:bg-[#E87263] cursor-pointer"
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
                  <p className="text-center text-xs text-[#7A7065] dark:text-[#A99E93]">
                    Passkeys are not supported in this browser and Google sign-in is not configured
                    yet.
                  </p>
                )}
              </div>
            )}

            {error && (
              <p
                role="alert"
                className="mt-3 rounded-xl border border-[#EED9D6] bg-[#FDF3F2] px-3 py-2 text-xs font-medium text-[#A23D43] dark:border-[#D96B5E]/35 dark:bg-[#342220] dark:text-[#F49C92]"
              >
                {error}
              </p>
            )}

            <p className="mt-4 text-center text-[11px] text-[#8C8177] dark:text-[#9D9185]">
              Any names you’ve already shortlisted on this browser will merge automatically.
            </p>
          </div>
        ) : (
          /* Signed-in view */
          <div>
            <div className="flex items-center gap-3 pr-8">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#E06354] font-serif text-base font-bold text-[#FAF7F2] shadow-sm shadow-[#E06354]/25">
                {getInitials(user.displayName)}
              </div>
              <div className="min-w-0 flex-1">
                {editingName ? (
                  <form onSubmit={handleSaveName} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      autoFocus
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      maxLength={40}
                      className="min-w-0 flex-1 rounded-lg border border-[#DFD5C7] bg-white px-2.5 py-1 text-sm font-semibold text-[#1F1C19] focus:border-[#E06354] focus:outline-none dark:border-[#3A322C] dark:bg-[#241F1C] dark:text-[#F4EFE9] dark:focus:border-[#F07C6E]"
                    />
                    <button
                      type="submit"
                      disabled={busyAction !== null}
                      className="rounded-lg bg-[#1F1C19] px-2.5 py-1 text-xs font-semibold text-white dark:bg-[#F2EAE0] dark:text-[#1A1614] cursor-pointer"
                    >
                      Save
                    </button>
                  </form>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <h2
                      id="account-modal-title"
                      className="truncate font-serif text-xl font-semibold text-[#1F1C19] dark:text-[#F4EFE9]"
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
                      className="text-[#8C8177] hover:text-[#1F1C19] dark:text-[#9D9185] dark:hover:text-[#F4EFE9] cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
                <p className="truncate text-xs text-[#7A7065] dark:text-[#A99E93]">
                  {user.email ?? 'Passkey account'}
                </p>
              </div>
            </div>

            {/* Cloud Sync Status */}
            <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-[#E6DDD0] bg-white px-4 py-3 dark:border-[#362F2A] dark:bg-[#241F1C]">
              <div className="flex items-center gap-2.5">
                {syncStatus === 'syncing' ? (
                  <LoaderCircle className="h-4 w-4 animate-spin text-[#D4942A] dark:text-[#EBB34B]" />
                ) : syncStatus === 'offline' || syncStatus === 'error' ? (
                  <CloudOff className="h-4 w-4 text-[#C45549] dark:text-[#EA7B6E]" />
                ) : (
                  <Cloud className="h-4 w-4 text-[#2E7D5B] dark:text-[#57C995]" />
                )}
                <div>
                  <p className="text-xs font-semibold text-[#1F1C19] dark:text-[#F4EFE9]">
                    {syncStatus === 'syncing'
                      ? 'Syncing changes…'
                      : syncStatus === 'offline'
                        ? 'Offline — saved locally'
                        : syncStatus === 'error'
                          ? 'Sync paused — will retry'
                          : 'Cloud sync active'}
                  </p>
                  <p className="text-[11px] text-[#7A7065] dark:text-[#A99E93]">
                    {lastSyncedAt ? `Last synced ${formatDate(lastSyncedAt)}` : 'Up to date'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={syncStatus === 'syncing'}
                onClick={() => void onSyncNow()}
                className="inline-flex items-center gap-1 rounded-xl border border-[#E4DACE] bg-[#FAF7F2] px-2.5 py-1.5 text-[11px] font-semibold text-[#4E463F] hover:border-[#CBBDAE] hover:text-[#1F1C19] disabled:opacity-45 dark:border-[#3A322C] dark:bg-[#1C1816] dark:text-[#CFC5BA] dark:hover:border-[#524840] dark:hover:text-[#F4EFE9] cursor-pointer"
              >
                <RefreshCw className={`h-3 w-3 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                Sync
              </button>
            </div>

            {/* Sign-in Methods */}
            <div className="mt-5 space-y-3">
              <h3 className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-[#6E655D] uppercase dark:text-[#A99E93]">
                <ShieldCheck className="h-3.5 w-3.5" />
                Sign-in Methods
              </h3>

              {/* Google row */}
              {(user.hasGoogle || googleEnabled) && (
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#E6DDD0] bg-white px-3.5 py-2.5 dark:border-[#362F2A] dark:bg-[#241F1C]">
                  <div className="flex items-center gap-2.5">
                    <GoogleIcon />
                    <div>
                      <p className="text-xs font-semibold text-[#1F1C19] dark:text-[#F4EFE9]">
                        Google
                      </p>
                      <p className="text-[11px] text-[#7A7065] dark:text-[#A99E93]">
                        {user.hasGoogle ? (user.email ?? 'Connected') : 'Add Google as a backup login'}
                      </p>
                    </div>
                  </div>
                  {user.hasGoogle ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F6EE] px-2.5 py-0.5 text-[10px] font-bold text-[#226B4A] dark:bg-[#2E7D5B]/25 dark:text-[#8FDAB4]">
                      <Check className="h-3 w-3" />
                      Connected
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={onLinkGoogle}
                      className="rounded-xl border border-[#DFD5C7] bg-[#FAF7F2] px-2.5 py-1 text-[11px] font-semibold text-[#1F1C19] hover:border-[#CBBDAE] dark:border-[#3A322C] dark:bg-[#1C1816] dark:text-[#F4EFE9] dark:hover:border-[#524840] cursor-pointer"
                    >
                      Connect
                    </button>
                  )}
                </div>
              )}

              {/* Passkeys card */}
              <div className="rounded-2xl border border-[#E6DDD0] bg-white p-3.5 dark:border-[#362F2A] dark:bg-[#241F1C]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <KeyRound className="h-4 w-4 text-[#E06354] dark:text-[#F07C6E]" />
                    <span className="text-xs font-semibold text-[#1F1C19] dark:text-[#F4EFE9]">
                      Passkeys ({user.passkeys.length})
                    </span>
                  </div>
                  {passkeySupported && (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleAddPasskey}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#1F1C19] px-2.5 py-1 text-[11px] font-semibold text-[#FAF7F2] hover:bg-[#332E29] disabled:opacity-50 dark:bg-[#F2EAE0] dark:text-[#1A1614] dark:hover:bg-[#E4DACD] cursor-pointer"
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
                  <p className="mt-2 text-[11px] text-[#7A7065] dark:text-[#A99E93]">
                    Add a passkey for one-tap sign-in with Face ID, Touch ID, or iCloud Keychain.
                  </p>
                ) : (
                  <ul className="mt-2.5 divide-y divide-[#F3ECE2] dark:divide-[#2F2925]">
                    {user.passkeys.map((pk) => (
                      <li
                        key={pk.id}
                        className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-semibold text-[#1F1C19] dark:text-[#F4EFE9]">
                              {pk.label}
                            </span>
                            {pk.backedUp && (
                              <span className="rounded-full bg-[#F4EEE6] px-1.5 py-0.2 text-[9px] font-semibold text-[#6A6056] dark:bg-[#312A25] dark:text-[#CFC5BA]">
                                Synced
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-[#8C8177] dark:text-[#9D9185]">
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
                          className="flex h-7 w-7 items-center justify-center rounded-full text-[#9B8F83] transition-colors hover:bg-[#FDF1F0] hover:text-[#C45549] disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-[#9B8F83] dark:text-[#8E8378] dark:hover:bg-[#D96B5E]/18 dark:hover:text-[#F08275] cursor-pointer disabled:cursor-not-allowed"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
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
                className="mt-3 rounded-xl border border-[#EED9D6] bg-[#FDF3F2] px-3 py-2 text-xs font-medium text-[#A23D43] dark:border-[#D96B5E]/35 dark:bg-[#342220] dark:text-[#F49C92]"
              >
                {error}
              </p>
            )}

            {/* Footer actions */}
            <div className="mt-5 space-y-2 border-t border-[#EAE2D6] pt-4 dark:border-[#2E2823]">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleSignOut()}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#DFD5C7] bg-white px-4 py-2.5 text-xs font-semibold text-[#1F1C19] transition-colors hover:bg-[#F5EFE6] disabled:opacity-50 dark:border-[#362F2A] dark:bg-[#241F1C] dark:text-[#F4EFE9] dark:hover:border-[#524840] dark:hover:bg-[#2D2723] cursor-pointer"
              >
                {busyAction === 'signout' ? (
                  <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <LogOut className="h-3.5 w-3.5" />
                )}
                Sign Out
              </button>

              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="w-full py-1 text-center text-[11px] font-medium text-[#8C8177] hover:text-[#C45549] dark:text-[#9D9185] dark:hover:text-[#F08275] cursor-pointer"
                >
                  Delete account & synced data
                </button>
              ) : (
                <div className="rounded-xl border border-[#EED9D6] bg-[#FDF3F2] p-3 text-center dark:border-[#D96B5E]/35 dark:bg-[#342220]">
                  <p className="text-xs font-semibold text-[#A23D43] dark:text-[#F49C92]">
                    Permanently delete your account and cloud shortlist?
                  </p>
                  <div className="mt-2.5 flex justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="rounded-lg border border-[#DFD5C7] bg-white px-3 py-1.5 text-xs font-semibold text-[#4E463F] dark:border-[#3A322C] dark:bg-[#241F1C] dark:text-[#DDD4CA] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void handleDeleteAccount()}
                      className="rounded-lg bg-[#C45549] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#AE463B] disabled:opacity-50 cursor-pointer"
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
