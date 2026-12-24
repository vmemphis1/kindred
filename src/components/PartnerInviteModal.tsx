import { useEffect, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import { BrandMark } from './BrandMark';

interface PartnerInviteModalProps {
  isOpen: boolean;
  shortlistCount: number;
  /** Joining takes this person out of the session they already share with someone. */
  leavesSession: boolean;
  onJoin: () => Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
}

export function PartnerInviteModal({
  isOpen,
  shortlistCount,
  leavesSession,
  onJoin,
  onClose,
}: PartnerInviteModalProps) {
  const [isJoining, setIsJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { mounted, visible } = useAnimatedPresence(isOpen, 220);

  useEffect(() => {
    if (!mounted) setError(null);
  }, [mounted]);

  useEffect(() => {
    // Closing the dialog declines the invite, so it has to stay while an answer is on its way.
    if (!isOpen || isJoining) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isJoining, onClose]);

  if (!mounted) return null;

  const handleJoin = async () => {
    setError(null);
    setIsJoining(true);
    const result = await onJoin();
    setIsJoining(false);
    if (!result.ok && result.error) setError(result.error);
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 transition-opacity duration-200 ease-out dark:bg-black/65 ${
        visible ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="partner-invite-title"
        className={`relative max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto rounded-[28px] border border-line bg-canvas px-6 py-8 text-center paper-card transition-all sm:px-8 sm:py-9 ${
          visible
            ? 'translate-y-0 scale-100 opacity-100 duration-260 ease-[cubic-bezier(0.22,1,0.36,1)]'
            : 'translate-y-2 scale-97 opacity-0 duration-180 ease-in'
        }`}
      >
        <BrandMark className="mx-auto h-9 w-9 text-rose" />
        <h1
          id="partner-invite-title"
          className="mt-4 font-serif text-[28px] font-normal leading-tight tracking-[-0.02em] text-balance text-ink"
        >
          Find names you both love
        </h1>
        <p className="mx-auto mt-2 max-w-[270px] text-[13px] leading-relaxed text-ink-secondary">
          Your partner invited you to a blind session. You each shortlist on your own, and a name is
          only revealed once you’ve both picked it.
        </p>

        {(shortlistCount > 0 || leavesSession) && (
          <div className="mt-5 space-y-1 rounded-2xl border border-line bg-surface px-4 py-3 text-xs leading-relaxed text-ink-secondary">
            {shortlistCount > 0 && (
              <p>
                {shortlistCount === 1
                  ? 'The name you’ve already shortlisted counts too.'
                  : `The ${shortlistCount} names you’ve already shortlisted count too.`}
              </p>
            )}
            {leavesSession && <p>Joining ends the blind session you’re in now.</p>}
          </div>
        )}

        {error && (
          <p
            role="alert"
            className="animate-pop-in mt-4 rounded-xl border border-rose/30 bg-rose-soft px-3 py-2 text-xs font-medium text-rose"
          >
            {error}
          </p>
        )}

        <button
          type="button"
          disabled={isJoining}
          onClick={() => void handleJoin()}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-sage-fill px-5 py-3 text-sm font-medium text-on-accent transition-[background-color,transform] duration-150 hover:bg-sage-hover active:scale-[0.98] disabled:opacity-60 cursor-pointer"
        >
          {isJoining && <LoaderCircle className="h-4 w-4 animate-spin" />}
          Join Session
        </button>
        <button
          type="button"
          disabled={isJoining}
          onClick={onClose}
          className="mt-3 w-full py-1 text-center text-xs font-medium text-ink-secondary transition-colors hover:text-ink cursor-pointer"
        >
          Not now
        </button>
      </div>
    </div>
  );
}
