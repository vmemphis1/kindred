import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ALL_NAMES, NAMES_BY_ID } from '../data/names';
import type {
  BabyName,
  FilterState,
  GenderFilter,
  PartnerSession,
  PartnerSessionStatus,
  PersistedState,
  ShortlistEntry,
  SyncStatus,
} from '../types';
import { parsePartnerLink, type PartnerInvite, type PartnerLink } from '../utils/share';
import {
  DEFAULT_FILTERS,
  DEFAULT_STATE,
  hasMeaningfulState,
  mergePersistedStates,
  sanitizePersistedState,
} from '../utils/state';

const STORAGE_KEY = 'kindred_baby_names_v1';
// The blind session has a key of its own. Every open tab saves again what it reads from another one, and a
// tab still running a version from before blind sessions would leave the session out and so delete it.
const SESSION_STORAGE_KEY = 'kindred_partner_session_v1';
const SYNC_DEBOUNCE_MS = 1500;

interface SyncGetResponse {
  state: PersistedState | null;
  version: number;
  updatedAt: number | null;
}

interface SyncPutConflictResponse {
  error: 'conflict';
  state: PersistedState;
  version: number;
  updatedAt: number;
}

function loadPersistedState(): PersistedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const rawSession = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw && !rawSession) return DEFAULT_STATE;
    return sanitizePersistedState({
      ...JSON.parse(raw ?? '{}'),
      partnerSession: JSON.parse(rawSession ?? 'null'),
    });
  } catch {
    return DEFAULT_STATE;
  }
}

function clearHash() {
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
}

export function matchesFilters(name: BabyName, filters: FilterState): boolean {
  if (filters.gender !== 'all') {
    if (filters.gender === 'unisex') {
      if (name.gender !== 'unisex') return false;
    } else {
      if (name.gender !== filters.gender) return false;
    }
  }

  if (filters.regions.length > 0 && !filters.regions.includes(name.region)) {
    return false;
  }

  if (filters.letters.length > 0) {
    const first = name.name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .charAt(0)
      .toUpperCase();
    if (!filters.letters.some((l) => l.toUpperCase() === first)) return false;
  }

  return true;
}

export function useKindredStore(syncUserId: string | null = null) {
  const [state, setState] = useState<PersistedState>(() => loadPersistedState());
  const [partnerImportBanner, setPartnerImportBanner] = useState<string | null>(null);
  const [pendingInvite, setPendingInvite] = useState<PartnerInvite | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [settledUserId, setSettledUserId] = useState<string | null>(null);

  const stateRef = useRef(state);
  stateRef.current = state;

  const userIdRef = useRef(syncUserId);
  userIdRef.current = syncUserId;

  const hydratedUserIdRef = useRef<string | null>(null);
  const serverVersionRef = useRef<number>(0);
  const dirtyRef = useRef(false);
  const inFlightRef = useRef(false);
  const skipNextDirtyRef = useRef(false);
  const debounceTimerRef = useRef<number | null>(null);

  const applyRemoteState = useCallback((next: PersistedState) => {
    skipNextDirtyRef.current = true;
    stateRef.current = next;
    setState(next);
  }, []);

  const pushStateToCloud = useCallback(
    async (overrideState?: PersistedState, isRetry = false): Promise<boolean> => {
      const activeUserId = userIdRef.current;
      if (!activeUserId) return false;

      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }

      if (inFlightRef.current && !isRetry) {
        dirtyRef.current = true;
        return false;
      }

      const payloadState = overrideState ?? stateRef.current;
      const serializedAtStart = JSON.stringify(payloadState);
      inFlightRef.current = true;
      dirtyRef.current = false;
      setSyncStatus('syncing');

      try {
        const res = await fetch('/api/sync', {
          method: 'PUT',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            state: payloadState,
            baseVersion: serverVersionRef.current,
          }),
        });

        if (userIdRef.current !== activeUserId) {
          return false;
        }

        if (res.status === 409) {
          const conflict = (await res.json()) as SyncPutConflictResponse;
          serverVersionRef.current = conflict.version;
          const merged = mergePersistedStates(stateRef.current, sanitizePersistedState(conflict.state));
          applyRemoteState(merged);
          if (!isRetry) {
            inFlightRef.current = false;
            return pushStateToCloud(merged, true);
          }
          setSyncStatus('error');
          return false;
        }

        if (!res.ok) {
          dirtyRef.current = true;
          setSyncStatus(res.status === 401 ? 'idle' : 'error');
          return false;
        }

        const saved = (await res.json()) as { version: number; updatedAt: number };
        serverVersionRef.current = saved.version;
        setLastSyncedAt(saved.updatedAt);

        // If the user swiped again while this request was in flight, schedule another sync
        if (JSON.stringify(stateRef.current) !== serializedAtStart) {
          dirtyRef.current = true;
          debounceTimerRef.current = window.setTimeout(() => {
            void pushStateToCloud();
          }, SYNC_DEBOUNCE_MS);
        } else {
          setSyncStatus('synced');
        }
        return true;
      } catch {
        dirtyRef.current = true;
        setSyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error');
        return false;
      } finally {
        inFlightRef.current = false;
      }
    },
    [applyRemoteState],
  );

  // Pull & merge cloud state whenever a user signs in
  useEffect(() => {
    if (!syncUserId) {
      hydratedUserIdRef.current = null;
      serverVersionRef.current = 0;
      dirtyRef.current = false;
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      setSyncStatus('idle');
      setLastSyncedAt(null);
      setSettledUserId(null);
      return;
    }

    let cancelled = false;
    setSyncStatus('syncing');

    void (async () => {
      try {
        const res = await fetch('/api/sync', {
          credentials: 'same-origin',
          cache: 'no-store',
        });
        if (cancelled) return;

        if (!res.ok) {
          setSyncStatus(res.status === 401 ? 'idle' : 'error');
          return;
        }

        const data = (await res.json()) as SyncGetResponse;
        if (cancelled) return;

        serverVersionRef.current = data.version;
        const local = stateRef.current;

        if (data.state) {
          const remote = sanitizePersistedState(data.state);
          if (hasMeaningfulState(local)) {
            const merged = mergePersistedStates(local, remote);
            applyRemoteState(merged);
            hydratedUserIdRef.current = syncUserId;

            if (JSON.stringify(merged) !== JSON.stringify(remote)) {
              await pushStateToCloud(merged);
            } else {
              setLastSyncedAt(data.updatedAt ?? Date.now());
              setSyncStatus('synced');
            }
          } else {
            applyRemoteState(remote);
            hydratedUserIdRef.current = syncUserId;
            setLastSyncedAt(data.updatedAt ?? Date.now());
            setSyncStatus('synced');
          }
        } else {
          hydratedUserIdRef.current = syncUserId;
          if (hasMeaningfulState(local) || local.hasOnboarded) {
            await pushStateToCloud(local);
          } else {
            setLastSyncedAt(null);
            setSyncStatus('synced');
          }
        }
      } catch {
        if (!cancelled) {
          setSyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error');
        }
      } finally {
        if (!cancelled) setSettledUserId(syncUserId);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [syncUserId, applyRemoteState, pushStateToCloud]);

  // Persist to localStorage automatically on every change & schedule cloud sync when signed in
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, partnerSession: undefined }));
    } catch {
      // Ignore storage quota errors cleanly
    }

    if (skipNextDirtyRef.current) {
      skipNextDirtyRef.current = false;
      return;
    }

    if (!userIdRef.current || hydratedUserIdRef.current !== userIdRef.current) {
      return;
    }

    dirtyRef.current = true;
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = window.setTimeout(() => {
      void pushStateToCloud();
    }, SYNC_DEBOUNCE_MS);
  }, [state, pushStateToCloud]);

  useEffect(() => {
    try {
      if (state.partnerSession) {
        window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(state.partnerSession));
      } else {
        window.localStorage.removeItem(SESSION_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota errors cleanly
    }
  }, [state.partnerSession]);

  // Flush pending cloud sync when tab goes hidden/closes, and retry when coming back online
  useEffect(() => {
    if (!syncUserId) return;

    const flushKeepalive = () => {
      if (!dirtyRef.current || !userIdRef.current || hydratedUserIdRef.current !== userIdRef.current) {
        return;
      }
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      dirtyRef.current = false;
      try {
        void fetch('/api/sync', {
          method: 'PUT',
          credentials: 'same-origin',
          keepalive: true,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            state: stateRef.current,
            baseVersion: serverVersionRef.current,
          }),
        });
      } catch {
        // Ignore keepalive errors on unload
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushKeepalive();
      }
    };

    const handleOnline = () => {
      if (dirtyRef.current) {
        void pushStateToCloud();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', flushKeepalive);
    window.addEventListener('online', handleOnline);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', flushKeepalive);
      window.removeEventListener('online', handleOnline);
    };
  }, [syncUserId, pushStateToCloud]);

  // Sync across multiple browser tabs
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY || event.key === SESSION_STORAGE_KEY) {
        applyRemoteState(loadPersistedState());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [applyRemoteState]);

  /**
   * Opens a link or code from a partner. A copy of their list is loaded straight away, except during a
   * blind session, which it would spoil. An invite waits in `pendingInvite` until it is accepted.
   */
  const openPartnerLink = useCallback((input: string): PartnerLink | null => {
    const link = parsePartnerLink(input);
    if (link?.kind === 'invite') {
      setPendingInvite({ id: link.id, invite: link.invite });
    } else if (link && !stateRef.current.partnerSession) {
      setState((prev) => ({
        ...prev,
        hasOnboarded: true,
        partnerList: {
          label: 'Partner',
          ids: link.ids,
          importedAt: Date.now(),
        },
      }));
    }
    return link;
  }, []);

  // Open a partner's link (#partner=...) on initial visit or hash change
  useEffect(() => {
    const processHash = () => {
      if (!window.location.hash.includes('partner=')) return;
      const link = openPartnerLink(window.location.hash);
      // An invite stays in the address until it is accepted or declined, so a reload does not lose it.
      if (link?.kind !== 'list') return;
      setPartnerImportBanner(
        stateRef.current.partnerSession
          ? 'You’re in a blind session, so that full list wasn’t opened.'
          : `Loaded partner's shortlist (${link.ids.length} names)!`,
      );
      clearHash();
    };
    processHash();
    window.addEventListener('hashchange', processHash);
    return () => window.removeEventListener('hashchange', processHash);
  }, [openPartnerLink]);

  const closeInvite = useCallback(() => {
    setPendingInvite(null);
    clearHash();
  }, []);

  const syncNow = useCallback(async () => {
    if (!userIdRef.current) return false;
    return pushStateToCloud();
  }, [pushStateToCloud]);

  const flushSyncBeforeSignOut = useCallback(async () => {
    if (dirtyRef.current && userIdRef.current && hydratedUserIdRef.current === userIdRef.current) {
      await pushStateToCloud();
    }
  }, [pushStateToCloud]);

  const clearLocalData = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    hydratedUserIdRef.current = null;
    serverVersionRef.current = 0;
    dirtyRef.current = false;
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    applyRemoteState(DEFAULT_STATE);
  }, [applyRemoteState]);

  const passedSet = useMemo(() => new Set(state.passedIds), [state.passedIds]);
  const shortlistIdsSet = useMemo(() => new Set(Object.keys(state.shortlist)), [state.shortlist]);
  // The partner's names that this person may know about: only the matches during a blind session,
  // and otherwise the list their partner sent them.
  const partnerIdSet = useMemo(
    () => new Set(state.partnerSession?.matchIds ?? state.partnerList?.ids ?? []),
    [state.partnerSession, state.partnerList],
  );

  // Total matching pool (for progress counters)
  const matchingPool = useMemo(
    () => ALL_NAMES.filter((n) => matchesFilters(n, state.filters)),
    [state.filters],
  );

  // Unseen cards in the current filtered deck
  const deck = useMemo(
    () => matchingPool.filter((n) => !passedSet.has(n.id) && !shortlistIdsSet.has(n.id)),
    [matchingPool, passedSet, shortlistIdsSet],
  );

  const mutualMatchIds = useMemo(
    () => Array.from(partnerIdSet).filter((id) => Boolean(state.shortlist[id])),
    [partnerIdSet, state.shortlist],
  );

  const completeOnboarding = useCallback((gender: GenderFilter, surname: string) => {
    setState((prev) => ({
      ...prev,
      hasOnboarded: true,
      surname: surname.trim(),
      filters: { ...prev.filters, gender },
    }));
  }, []);

  const setGender = useCallback((gender: GenderFilter) => {
    setState((prev) => ({
      ...prev,
      filters: { ...prev.filters, gender },
    }));
  }, []);

  const updateFilters = useCallback((updater: Partial<FilterState>) => {
    setState((prev) => ({
      ...prev,
      filters: { ...prev.filters, ...updater },
    }));
  }, []);

  const resetFilters = useCallback(() => {
    setState((prev) => {
      if (prev.filters.regions.length === 0 && prev.filters.letters.length === 0) {
        return prev;
      }
      return {
        ...prev,
        filters: { ...DEFAULT_FILTERS, gender: prev.filters.gender },
      };
    });
  }, []);

  const setSurname = useCallback((surname: string) => {
    setState((prev) => ({ ...prev, surname }));
  }, []);

  const recordSwipe = useCallback((id: string, decision: 'like' | 'pass' | 'super') => {
    setState((prev) => {
      const nextShortlist = { ...prev.shortlist };
      let nextPassed = prev.passedIds;

      if (decision === 'like' || decision === 'super') {
        nextShortlist[id] = {
          id,
          addedAt: Date.now(),
          superLiked: decision === 'super',
        };
        if (nextPassed.includes(id)) {
          nextPassed = nextPassed.filter((pid) => pid !== id);
        }
      } else {
        delete nextShortlist[id];
        if (!nextPassed.includes(id)) {
          nextPassed = [...nextPassed, id];
        }
      }

      const nextHistory = [
        ...prev.history.slice(-79),
        { id, decision, timestamp: Date.now() },
      ];

      return {
        ...prev,
        shortlist: nextShortlist,
        passedIds: nextPassed,
        history: nextHistory,
      };
    });
  }, []);

  const undoLastSwipe = useCallback((): BabyName | null => {
    let restored: BabyName | null = null;
    setState((prev) => {
      if (prev.history.length === 0) return prev;
      const last = prev.history[prev.history.length - 1];
      restored = NAMES_BY_ID.get(last.id) ?? null;

      const nextShortlist = { ...prev.shortlist };
      let nextPassed = prev.passedIds;

      if (last.decision === 'like' || last.decision === 'super') {
        delete nextShortlist[last.id];
      } else {
        nextPassed = nextPassed.filter((pid) => pid !== last.id);
      }

      return {
        ...prev,
        shortlist: nextShortlist,
        passedIds: nextPassed,
        history: prev.history.slice(0, -1),
      };
    });
    return restored;
  }, []);

  const toggleShortlistFromBrowse = useCallback((id: string) => {
    setState((prev) => {
      const nextShortlist = { ...prev.shortlist };
      if (nextShortlist[id]) {
        delete nextShortlist[id];
      } else {
        nextShortlist[id] = {
          id,
          addedAt: Date.now(),
          superLiked: false,
        };
      }
      return {
        ...prev,
        shortlist: nextShortlist,
        passedIds: prev.passedIds.filter((pid) => pid !== id),
      };
    });
  }, []);

  const removeFromShortlist = useCallback((id: string): ShortlistEntry | null => {
    let removed: ShortlistEntry | null = null;
    setState((prev) => {
      if (!prev.shortlist[id]) return prev;
      removed = prev.shortlist[id];
      const nextShortlist = { ...prev.shortlist };
      delete nextShortlist[id];
      return {
        ...prev,
        shortlist: nextShortlist,
      };
    });
    return removed;
  }, []);

  const restoreToShortlist = useCallback((entry: ShortlistEntry) => {
    setState((prev) => ({
      ...prev,
      shortlist: {
        ...prev.shortlist,
        [entry.id]: entry,
      },
      passedIds: prev.passedIds.filter((pid) => pid !== entry.id),
    }));
  }, []);

  const toggleSuperLike = useCallback((id: string) => {
    setState((prev) => {
      const existing = prev.shortlist[id];
      if (!existing) return prev;
      return {
        ...prev,
        shortlist: {
          ...prev.shortlist,
          [id]: { ...existing, superLiked: !existing.superLiked },
        },
      };
    });
  }, []);

  const resetPassedNames = useCallback(() => {
    setState((prev) => ({
      ...prev,
      passedIds: [],
      history: prev.history.filter((h) => h.decision !== 'pass'),
    }));
  }, []);

  const clearPartnerList = useCallback(() => {
    setState((prev) => {
      const next = { ...prev };
      delete next.partnerList;
      return next;
    });
  }, []);

  const beginPartnerSession = useCallback((session: PartnerSession) => {
    setState((prev) => {
      const next = { ...prev, hasOnboarded: true, partnerSession: session };
      delete next.partnerList;
      return next;
    });
  }, []);

  const updatePartnerSession = useCallback((id: string, status: PartnerSessionStatus) => {
    setState((prev) => {
      const session = prev.partnerSession;
      if (session?.id !== id) return prev;
      if (
        session.partnerJoined === status.partnerJoined &&
        session.matchIds.join() === status.matches.join()
      ) {
        return prev;
      }
      const next = { ...session, partnerJoined: status.partnerJoined, matchIds: status.matches };
      if (next.partnerJoined) delete next.invite;
      return { ...prev, partnerSession: next };
    });
  }, []);

  /** Leaves the session. The matches it revealed stay, as a list of names from the partner. */
  const closePartnerSession = useCallback((id: string) => {
    setState((prev) => {
      const session = prev.partnerSession;
      if (session?.id !== id) return prev;
      const next = { ...prev };
      delete next.partnerSession;
      if (session.matchIds.length > 0) {
        next.partnerList = { label: 'Partner', ids: session.matchIds, importedAt: Date.now() };
      }
      return next;
    });
  }, []);

  const activeExtraFilterCount = useMemo(() => {
    let count = 0;
    if (state.filters.regions.length > 0) count++;
    if (state.filters.letters.length > 0) count++;
    return count;
  }, [state.filters]);

  return {
    state,
    deck,
    matchingPoolCount: matchingPool.length,
    shortlistCount: Object.keys(state.shortlist).length,
    passedCount: state.passedIds.length,
    partnerIdSet,
    mutualMatchIds,
    activeExtraFilterCount,
    partnerImportBanner,
    pendingInvite,
    // False while a signed-in person's saved names are still on their way from the cloud.
    cloudReady: !syncUserId || settledUserId === syncUserId,
    syncStatus,
    lastSyncedAt,
    syncNow,
    flushSyncBeforeSignOut,
    clearLocalData,
    dismissPartnerBanner: () => setPartnerImportBanner(null),
    completeOnboarding,
    setGender,
    updateFilters,
    resetFilters,
    setSurname,
    recordSwipe,
    undoLastSwipe,
    toggleShortlistFromBrowse,
    removeFromShortlist,
    restoreToShortlist,
    toggleSuperLike,
    resetPassedNames,
    openPartnerLink,
    closeInvite,
    clearPartnerList,
    beginPartnerSession,
    updatePartnerSession,
    closePartnerSession,
  };
}
