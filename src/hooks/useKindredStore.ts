import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ALL_NAMES, NAMES_BY_ID } from '../data/names';
import type {
  BabyName,
  FilterState,
  GenderFilter,
  PersistedState,
  ShortlistEntry,
  SyncStatus,
} from '../types';
import { decodeShortlistCode, validatePartnerIds } from '../utils/share';
import {
  DEFAULT_FILTERS,
  DEFAULT_STATE,
  hasMeaningfulState,
  mergePersistedStates,
  sanitizePersistedState,
} from '../utils/state';

const STORAGE_KEY = 'kindred_baby_names_v1';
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
    if (!raw) return DEFAULT_STATE;
    return sanitizePersistedState(JSON.parse(raw));
  } catch {
    return DEFAULT_STATE;
  }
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

  if (filters.vibes.length > 0 && !filters.vibes.some((v) => name.vibes.includes(v))) {
    return false;
  }

  if (filters.letter) {
    const first = name.name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .charAt(0)
      .toUpperCase();
    if (first !== filters.letter.toUpperCase()) return false;
  }

  if (filters.length !== 'all') {
    const len = name.name.replace(/[\s'-]/g, '').length;
    if (filters.length === 'short' && len > 4) return false;
    if (filters.length === 'medium' && (len < 5 || len > 7)) return false;
    if (filters.length === 'long' && len < 8) return false;
  }

  return true;
}

export function useKindredStore(syncUserId: string | null = null) {
  const [state, setState] = useState<PersistedState>(() => loadPersistedState());
  const [partnerImportBanner, setPartnerImportBanner] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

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
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [syncUserId, applyRemoteState, pushStateToCloud]);

  // Persist to localStorage automatically on every change & schedule cloud sync when signed in
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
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
      if (event.key === STORAGE_KEY) {
        applyRemoteState(loadPersistedState());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [applyRemoteState]);

  // Import partner shortlist from URL hash (#partner=k1.xxx) on initial visit or hash change
  useEffect(() => {
    const processHash = () => {
      if (!window.location.hash.includes('partner=')) return;
      const decoded = validatePartnerIds(decodeShortlistCode(window.location.hash));
      if (decoded.length > 0) {
        setState((prev) => ({
          ...prev,
          hasOnboarded: true,
          partnerList: {
            label: 'Partner',
            ids: decoded,
            importedAt: Date.now(),
          },
        }));
        setPartnerImportBanner(`Loaded partner's shortlist (${decoded.length} names)!`);
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    };
    processHash();
    window.addEventListener('hashchange', processHash);
    return () => window.removeEventListener('hashchange', processHash);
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
    } catch {
      // Ignore storage errors
    }
    applyRemoteState(DEFAULT_STATE);
  }, [applyRemoteState]);

  const passedSet = useMemo(() => new Set(state.passedIds), [state.passedIds]);
  const shortlistIdsSet = useMemo(() => new Set(Object.keys(state.shortlist)), [state.shortlist]);
  const partnerIdSet = useMemo(
    () => new Set(state.partnerList?.ids ?? []),
    [state.partnerList],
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

  const mutualMatchIds = useMemo(() => {
    if (!state.partnerList) return [];
    return state.partnerList.ids.filter((id) => Boolean(state.shortlist[id]));
  }, [state.partnerList, state.shortlist]);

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
    setState((prev) => ({
      ...prev,
      filters: { ...DEFAULT_FILTERS, gender: prev.filters.gender },
    }));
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
          note: prev.shortlist[id]?.note,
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

  const updateNote = useCallback((id: string, note: string) => {
    setState((prev) => {
      const existing = prev.shortlist[id];
      if (!existing) return prev;
      return {
        ...prev,
        shortlist: {
          ...prev.shortlist,
          [id]: { ...existing, note },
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

  const importPartnerCode = useCallback((codeOrUrl: string): number => {
    const decoded = validatePartnerIds(decodeShortlistCode(codeOrUrl));
    if (decoded.length === 0) return 0;
    setState((prev) => ({
      ...prev,
      partnerList: {
        label: 'Partner',
        ids: decoded,
        importedAt: Date.now(),
      },
    }));
    return decoded.length;
  }, []);

  const clearPartnerList = useCallback(() => {
    setState((prev) => {
      const next = { ...prev };
      delete next.partnerList;
      return next;
    });
  }, []);

  const activeExtraFilterCount = useMemo(() => {
    let count = 0;
    if (state.filters.regions.length > 0) count++;
    if (state.filters.vibes.length > 0) count++;
    if (state.filters.letter) count++;
    if (state.filters.length !== 'all') count++;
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
    updateNote,
    resetPassedNames,
    importPartnerCode,
    clearPartnerList,
  };
}
