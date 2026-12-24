import { useEffect, useState } from 'react';
import { Check, EyeOff, Link2, LoaderCircle, Sparkles, X } from 'lucide-react';
import type { PartnerSession, PersistedState } from '../types';
import { buildPartnerInviteUrl, buildPartnerShareUrl } from '../utils/share';

type ActionResult = { ok: boolean; error?: string };

export interface PartnerMatchPanelProps {
  shortlistIds: string[];
  partnerList: PersistedState['partnerList'];
  session: PartnerSession | undefined;
  matchCount: number;
  canStartSession: boolean;
  isSessionUnreachable: boolean;
  onStartSession: () => Promise<ActionResult>;
  onEndSession: () => Promise<ActionResult>;
  /** Returns false if the text is not a partner link or code. */
  onOpenLink: (codeOrUrl: string) => boolean;
  onClearList: () => void;
}

interface PartnerMatchPanelOwnProps extends PartnerMatchPanelProps {
  isOpen: boolean;
  copiedKey: string | null;
  onCopy: (key: string, text: string, message: string) => void;
  onClose: () => void;
}

const CARD = 'rounded-xl border border-line bg-surface p-3.5';
const PRIMARY_BUTTON =
  'inline-flex items-center justify-center gap-1.5 rounded-full bg-sage-fill px-4 py-2 text-xs font-medium text-on-accent transition-colors hover:bg-sage-hover disabled:opacity-60 cursor-pointer';
const FIELD =
  'min-w-0 flex-1 rounded-full border border-line bg-canvas px-3 py-1.5 text-xs text-ink placeholder:text-ink-muted focus:border-sage focus:outline-none';

/** Zero-login matching: a blind session with a partner, or a plain link that shows them the whole list. */
export function PartnerMatchPanel({
  isOpen,
  shortlistIds,
  partnerList,
  session,
  matchCount,
  canStartSession,
  isSessionUnreachable,
  copiedKey,
  onCopy,
  onClose,
  onStartSession,
  onEndSession,
  onOpenLink,
  onClearList,
}: PartnerMatchPanelOwnProps) {
  const [linkInput, setLinkInput] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) return;
    setConfirmEnd(false);
    setError(null);
  }, [isOpen]);

  const run = async (action: () => Promise<ActionResult>) => {
    setError(null);
    setIsBusy(true);
    const result = await action();
    setIsBusy(false);
    setConfirmEnd(false);
    if (!result.ok && result.error) setError(result.error);
  };

  const handleOpenLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onOpenLink(linkInput)) return;
    setLinkInput('');
    onClose();
  };

  const inviteUrl = session?.invite
    ? buildPartnerInviteUrl({ id: session.id, invite: session.invite })
    : null;

  return (
    <div
      inert={!isOpen}
      className={`collapsible-grid grid w-full text-left ${
        isOpen ? 'mt-5 grid-rows-[1fr] opacity-100' : 'mt-0 grid-rows-[0fr] opacity-0'
      }`}
    >
      <div className="overflow-hidden">
        <div className="rounded-2xl border border-sage/25 bg-sage-soft p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-xs font-semibold tracking-wide text-sage uppercase">
              <Sparkles className="h-3.5 w-3.5" strokeWidth={1.8} />
              Partner Match
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close partner panel"
              className="text-ink-secondary transition-colors hover:text-ink cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {session ? (
            <div className={`mt-3.5 ${CARD}`}>
              <p className="flex items-center gap-2 text-xs font-semibold text-ink">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    session.partnerJoined ? 'bg-sage' : 'animate-pulse bg-brass'
                  }`}
                />
                {session.partnerJoined ? 'You’re both in' : 'Waiting for your partner'}
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-ink-secondary">
                {session.partnerJoined
                  ? `${
                      matchCount === 0
                        ? 'No matches yet.'
                        : `${matchCount} ${matchCount === 1 ? 'match' : 'matches'} so far.`
                    } A name is only revealed once you’ve both picked it.`
                  : 'Send them this link. It works for one person.'}
              </p>

              {inviteUrl && (
                <div className="mt-3 flex gap-2">
                  <input
                    type="text"
                    readOnly
                    aria-label="Invite link"
                    value={inviteUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    className={FIELD}
                  />
                  <button
                    type="button"
                    onClick={() => onCopy('invite', inviteUrl, 'Invite link copied!')}
                    className={`shrink-0 ${PRIMARY_BUTTON}`}
                  >
                    {copiedKey === 'invite' ? (
                      <Check className="animate-badge-pop h-3.5 w-3.5" />
                    ) : (
                      <Link2 className="h-3.5 w-3.5" />
                    )}
                    {copiedKey === 'invite' ? 'Copied!' : 'Copy Invite'}
                  </button>
                </div>
              )}

              {isSessionUnreachable && (
                <p role="status" className="mt-2.5 text-[11px] font-medium text-rose">
                  Can’t reach the session right now. We’ll keep trying.
                </p>
              )}

              <div className="mt-3 flex min-h-7 flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-[11px]">
                {confirmEnd ? (
                  <>
                    <span className="font-medium text-ink">
                      {session.partnerJoined
                        ? 'End it for both of you? You each keep your matches.'
                        : 'End it? Your invite link will stop working.'}
                    </span>
                    <span className="flex gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmEnd(false)}
                        className="rounded-full border border-line bg-surface px-3 py-1.5 font-medium text-ink cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void run(onEndSession)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-rose px-3 py-1.5 font-medium text-on-accent transition-colors hover:bg-rose-hover disabled:opacity-60 cursor-pointer"
                      >
                        {isBusy && <LoaderCircle className="h-3 w-3 animate-spin" />}
                        End Session
                      </button>
                    </span>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmEnd(true)}
                    className="font-medium text-rose hover:underline cursor-pointer"
                  >
                    End session
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {canStartSession && (
                <div
                  className={`mt-3.5 ${CARD} sm:flex sm:items-center sm:justify-between sm:gap-5`}
                >
                  <div>
                    <p className="text-xs font-semibold text-ink">Blind session</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-ink-secondary">
                      You each shortlist on your own. A name is only revealed once you’ve both picked
                      it.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void run(onStartSession)}
                    className={`mt-3 w-full shrink-0 sm:mt-0 sm:w-auto ${PRIMARY_BUTTON}`}
                  >
                    {isBusy ? (
                      <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5" />
                    )}
                    Start Blind Session
                  </button>
                </div>
              )}

              <div className={`mt-3 grid gap-3 ${shortlistIds.length > 0 ? 'sm:grid-cols-2' : ''}`}>
                {shortlistIds.length > 0 && (
                  <div className={CARD}>
                    <p className="text-xs font-semibold text-ink">Share your full list</p>
                    <p className="mt-0.5 text-[11px] text-ink-secondary">
                      A private link that shows every name you’ve saved.
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        onCopy('link', buildPartnerShareUrl(shortlistIds), 'Partner match link copied!')
                      }
                      className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-line bg-canvas px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-line-strong cursor-pointer"
                    >
                      {copiedKey === 'link' ? (
                        <Check className="animate-badge-pop h-3.5 w-3.5 text-sage" />
                      ) : (
                        <Link2 className="h-3.5 w-3.5" />
                      )}
                      {copiedKey === 'link' ? 'Link Copied!' : 'Copy Share Link'}
                    </button>
                  </div>
                )}

                <form onSubmit={handleOpenLink} className={CARD}>
                  <label htmlFor="partner-link" className="block text-xs font-semibold text-ink">
                    Open your partner’s link
                  </label>
                  <p className="mt-0.5 text-[11px] text-ink-secondary">
                    Paste their invite or their full list.
                  </p>
                  <div className="mt-3 flex gap-2">
                    <input
                      id="partner-link"
                      type="text"
                      value={linkInput}
                      onChange={(e) => setLinkInput(e.target.value)}
                      placeholder="Paste link or code..."
                      className={FIELD}
                    />
                    <button
                      type="submit"
                      className="shrink-0 rounded-full bg-ink px-3.5 py-1.5 text-xs font-medium text-canvas transition-opacity hover:opacity-85 cursor-pointer"
                    >
                      Open
                    </button>
                  </div>
                </form>
              </div>
            </>
          )}

          {error && (
            <p
              role="alert"
              className="animate-pop-in mt-3 rounded-xl border border-rose/30 bg-rose-soft px-3 py-2 text-xs font-medium text-rose"
            >
              {error}
            </p>
          )}

          {partnerList && (
            <div className="mt-3 flex items-center justify-between rounded-xl bg-surface px-3.5 py-2 text-xs text-ink-secondary">
              <span>
                Partner list active: <strong className="text-ink">{partnerList.ids.length}</strong>{' '}
                {partnerList.ids.length === 1 ? 'name' : 'names'} (
                <strong className="text-sage">{matchCount}</strong> mutual)
              </span>
              <button
                type="button"
                onClick={onClearList}
                className="font-medium text-rose hover:underline cursor-pointer"
              >
                Remove
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
