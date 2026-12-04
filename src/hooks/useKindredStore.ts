import { useCallback, useEffect, useMemo, useState } from 'react';
import { ALL_NAMES, NAMES_BY_ID } from '../data/names';
import {
  ALL_VIBES,
  REGIONS,
  type BabyName,
  type CulturalRegion,
  type FilterState,
  type GenderFilter,
  type NameVibe,
  type PersistedState,
  type ShortlistEntry,
  type SwipeAction,
} from '../types';
import { decodeShortlistCode, validatePartnerIds } from '../utils/share';

const STORAGE_KEY = 'kindred_baby_names_v1';
const VALID_GENDERS = new Set<GenderFilter>(['all', 'girl', 'boy', 'unisex']);
const VALID_LENGTHS = new Set<FilterState['length']>(['all', 'short', 'medium', 'long']);
const VALID_REGIONS = new Set<CulturalRegion>(REGIONS.map((r) => r.id));
const VALID_VIBES = new Set<NameVibe>(ALL_VIBES);
const VALID_DECISIONS = new Set<SwipeAction['decision']>(['like', 'pass', 'super']);
const MAX_SURNAME_LENGTH = 32;
const MAX_NOTE_LENGTH = 140;

const DEFAULT_FILTERS: FilterState = {
  gender: 'all',
  regions: [],
  vibes: [],
  letter: '',
  length: 'all',
};

const DEFAULT_STATE: PersistedState = {
  version: 1,
  hasOnboarded: false,
  surname: '',
  filters: DEFAULT_FILTERS,
  shortlist: {},
  passedIds: [],
  history: [],
};

function loadPersistedState(): PersistedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    if (!parsed || typeof parsed !== 'object') return DEFAULT_STATE;

    const rawGender = parsed.filters?.gender;
    const rawLength = parsed.filters?.length;
    const rawLetter = typeof parsed.filters?.letter === 'string' ? parsed.filters.letter.trim().toUpperCase() : '';

    const mergedFilters: FilterState = {
      gender: rawGender && VALID_GENDERS.has(rawGender) ? rawGender : 'all',
      regions: Array.isArray(parsed.filters?.regions)
        ? parsed.filters.regions.filter((r): r is CulturalRegion => VALID_REGIONS.has(r))
        : [],
      vibes: Array.isArray(parsed.filters?.vibes)
        ? parsed.filters.vibes.filter((v): v is NameVibe => VALID_VIBES.has(v))
        : [],
      letter: /^[A-Z]$/.test(rawLetter) ? rawLetter : '',
      length: rawLength && VALID_LENGTHS.has(rawLength) ? rawLength : 'all',
    };

    const validShortlist: Record<string, ShortlistEntry> = Object.create(null);
    if (parsed.shortlist && typeof parsed.shortlist === 'object') {
      for (const [id, entry] of Object.entries(parsed.shortlist)) {
        if (NAMES_BY_ID.has(id) && entry && typeof entry === 'object') {
          validShortlist[id] = {
            id,
            addedAt: typeof entry.addedAt === 'number' && Number.isFinite(entry.addedAt) ? entry.addedAt : Date.now(),
            superLiked: Boolean(entry.superLiked),
            note: typeof entry.note === 'string' ? entry.note.slice(0, MAX_NOTE_LENGTH) : undefined,
          };
        }
      }
    }

    const validPassed = Array.isArray(parsed.passedIds)
      ? Array.from(
          new Set(
            parsed.passedIds.filter((id): id is string => typeof id === 'string' && NAMES_BY_ID.has(id)),
          ),
        )
      : [];

    const validHistory: SwipeAction[] = Array.isArray(parsed.history)
      ? parsed.history
          .filter(
            (h): h is SwipeAction =>
              Boolean(h) &&
              typeof h === 'object' &&
              typeof h.id === 'string' &&
              NAMES_BY_ID.has(h.id) &&
              VALID_DECISIONS.has(h.decision) &&
              typeof h.timestamp === 'number' &&
              Number.isFinite(h.timestamp),
          )
          .slice(-80)
      : [];

    let validPartnerList: PersistedState['partnerList'];
    if (
      parsed.partnerList &&
      typeof parsed.partnerList === 'object' &&
      Array.isArray(parsed.partnerList.ids)
    ) {
      const validIds = Array.from(
        new Set(
          parsed.partnerList.ids.filter(
            (id): id is string => typeof id === 'string' && NAMES_BY_ID.has(id),
          ),
        ),
      );
      if (validIds.length > 0) {
        validPartnerList = {
          label:
            typeof parsed.partnerList.label === 'string'
              ? parsed.partnerList.label.slice(0, 32)
              : 'Partner',
          ids: validIds,
          importedAt:
            typeof parsed.partnerList.importedAt === 'number' &&
            Number.isFinite(parsed.partnerList.importedAt)
              ? parsed.partnerList.importedAt
              : Date.now(),
        };
      }
    }

    return {
      version: 1,
      hasOnboarded: Boolean(parsed.hasOnboarded),
      surname: typeof parsed.surname === 'string' ? parsed.surname.slice(0, MAX_SURNAME_LENGTH) : '',
      filters: mergedFilters,
      shortlist: { ...validShortlist },
      passedIds: validPassed,
      history: validHistory,
      partnerList: validPartnerList,
    };
  } catch {
    return DEFAULT_STATE;
  }
}

export function matchesFilters(name: BabyName, filters: FilterState): boolean {
  if (filters.gender !== 'all') {
    if (filters.gender === 'unisex') {
      if (name.gender !== 'unisex') return false;
    } else {
      // Choosing Girl includes Girl + Unisex? Wait: parents choosing Girl usually want Girl names
      // (and can switch to All or Unisex anytime). Let's match exact gender when Girl/Boy/Unisex is chosen!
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

export function useKindredStore() {
  const [state, setState] = useState<PersistedState>(() => loadPersistedState());
  const [partnerImportBanner, setPartnerImportBanner] = useState<string | null>(null);

  // Persist to localStorage automatically on every change
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }, [state]);

  // Sync across multiple browser tabs
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) {
        setState(loadPersistedState());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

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
        // Clean hash so reload doesn't re-trigger banner
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    };
    processHash();
    window.addEventListener('hashchange', processHash);
    return () => window.removeEventListener('hashchange', processHash);
  }, []);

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
