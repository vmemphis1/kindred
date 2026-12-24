import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PartnerSession, PartnerSessionStatus, ShortlistEntry } from '../types';
import {
  createSessionToken,
  endPartnerSession,
  fetchPartnerStatus,
  joinPartnerSession,
  savePartnerPicks,
  startPartnerSession,
} from '../utils/partnerSession';
import type { PartnerInvite } from '../utils/share';

// A change to the shortlist is sent almost at once, but changes are never sent more often than the gap.
// That keeps two people swiping quickly on one connection within the server's limit.
const SEND_DELAY_MS = 400;
const SEND_GAP_MS = 2_000;

// Between changes, ask for news now and then, and less often while nothing happens. The longest wait is
// also how long after one person sees a match the other may still be waiting to hear about it.
const POLL_MIN_MS = 10_000;
const POLL_MAX_MS = 30_000;

const RETRY_MIN_MS = 5_000;
const RETRY_MAX_MS = 60_000;

export interface PartnerNews {
  partnerJustJoined: boolean;
  newMatches: string[];
}

interface PartnerSessionOptions {
  session: PartnerSession | undefined;
  shortlist: Record<string, ShortlistEntry>;
  /** False until this device has the person's latest names. Sending an older list would undo matches. */
  ready: boolean;
  onBegin: (session: PartnerSession) => void;
  onStatus: (sessionId: string, status: PartnerSessionStatus, news: PartnerNews) => void;
  onEnded: (sessionId: string) => void;
}

/**
 * Keeps a blind session going: sends this person's shortlist to the server whenever it changes, and finds
 * out which names have become matches. The server never says what else the partner has picked.
 */
export function usePartnerSession({
  session,
  shortlist,
  ready,
  onBegin,
  onStatus,
  onEnded,
}: PartnerSessionOptions) {
  // Name IDs never contain spaces, so one string can hold the whole list and be compared at a glance.
  const picks = useMemo(() => Object.keys(shortlist).sort().join(' '), [shortlist]);
  const [isUnreachable, setIsUnreachable] = useState(false);

  const latestRef = useRef({ session, picks, onStatus, onEnded });
  latestRef.current = { session, picks, onStatus, onEnded };
  const sendSoonRef = useRef<() => void>(() => undefined);
  const joinAttemptRef = useRef<{ id: string; token: string } | null>(null);

  const id = session?.id;
  const token = session?.token;

  useEffect(() => {
    if (!ready || !id || !token) return;

    const key = { id, token };
    let stopped = false;
    let busy = false;
    let timer: number | undefined;
    let timerDueAt = Infinity;
    let sentPicks: string | null = null;
    let nextSendAt = 0;
    let pollDelay = POLL_MIN_MS;
    let failures = 0;

    const schedule = (delay: number) => {
      const dueAt = Date.now() + delay;
      if (dueAt >= timerDueAt) return;
      window.clearTimeout(timer);
      timerDueAt = dueAt;
      timer = window.setTimeout(() => void sync(), delay);
    };

    const sync = async () => {
      timerDueAt = Infinity;
      // Whatever is in the way schedules the next round itself: the running request when it is done, and
      // a hidden page when it is shown again.
      if (stopped || busy || document.visibilityState === 'hidden') return;

      busy = true;
      const picksNow = latestRef.current.picks;
      const isSend = picksNow !== sentPicks;
      if (isSend) {
        sentPicks = picksNow;
        nextSendAt = Date.now() + SEND_GAP_MS;
      }
      const result = isSend
        ? await savePartnerPicks(key, toList(picksNow))
        : await fetchPartnerStatus(key);
      busy = false;
      if (stopped) return;

      if (result.ok) {
        const known = latestRef.current.session;
        const news: PartnerNews = {
          partnerJustJoined: result.data.partnerJoined && !known?.partnerJoined,
          newMatches: result.data.matches.filter((name) => !known?.matchIds.includes(name)),
        };
        latestRef.current.onStatus(id, result.data, news);

        failures = 0;
        setIsUnreachable(false);
        const isQuiet = !isSend && !news.partnerJustJoined && news.newMatches.length === 0;
        pollDelay = isQuiet ? Math.min(pollDelay * 1.5, POLL_MAX_MS) : POLL_MIN_MS;
        schedule(pollDelay);
        sendSoon();
      } else if (result.ended) {
        latestRef.current.onEnded(id);
      } else {
        if (isSend) sentPicks = null;
        failures += 1;
        setIsUnreachable(failures > 1);
        const retryDelay =
          result.retryAfterMs ?? Math.min(RETRY_MIN_MS * 2 ** (failures - 1), RETRY_MAX_MS);
        nextSendAt = Date.now() + retryDelay;
        schedule(retryDelay);
      }
    };

    const sendSoon = () => {
      if (latestRef.current.picks === sentPicks) return;
      schedule(Math.max(SEND_DELAY_MS, nextSendAt - Date.now()));
    };

    const catchUp = () => {
      pollDelay = POLL_MIN_MS;
      schedule(0);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        catchUp();
      } else if (latestRef.current.picks !== sentPicks) {
        // The app is being put away. Send the last changes without waiting for an answer.
        void savePartnerPicks(key, toList(latestRef.current.picks), true);
      }
    };

    sendSoonRef.current = sendSoon;
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', catchUp);
    void sync();

    return () => {
      stopped = true;
      window.clearTimeout(timer);
      sendSoonRef.current = () => undefined;
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', catchUp);
      setIsUnreachable(false);
    };
  }, [ready, id, token]);

  useEffect(() => {
    sendSoonRef.current();
  }, [picks]);

  const start = useCallback(async () => {
    const newToken = createSessionToken();
    const result = await startPartnerSession(newToken, toList(latestRef.current.picks));
    if (!result.ok) return result;
    onBegin({
      ...result.data,
      token: newToken,
      startedAt: Date.now(),
      partnerJoined: false,
      matchIds: [],
    });
    return { ok: true as const };
  }, [onBegin]);

  const join = useCallback(
    async (invite: PartnerInvite) => {
      // An invite works once. Trying again with the same token tells the server it is still the same person.
      if (joinAttemptRef.current?.id !== invite.id) {
        joinAttemptRef.current = { id: invite.id, token: createSessionToken() };
      }
      const attempt = joinAttemptRef.current;
      const previous = latestRef.current.session;
      const result = await joinPartnerSession(invite, attempt.token, toList(latestRef.current.picks));
      if (!result.ok) return result;

      if (previous) void endPartnerSession(previous);
      const matchIds = result.data.matches;
      onBegin({ ...attempt, startedAt: Date.now(), partnerJoined: true, matchIds });
      return { ok: true as const, matchCount: matchIds.length };
    },
    [onBegin],
  );

  /** Ends the session for both people. */
  const end = useCallback(async () => {
    const current = latestRef.current.session;
    if (!current) return { ok: true as const };
    const result = await endPartnerSession(current);
    if (!result.ok && !result.ended) return result;
    // The regular check may have noticed the end first.
    if (latestRef.current.session?.id === current.id) latestRef.current.onEnded(current.id);
    return { ok: true as const };
  }, []);

  return { isUnreachable, start, join, end };
}

function toList(picks: string): string[] {
  return picks ? picks.split(' ') : [];
}
