import { NAMES_BY_ID } from '../data/names';
import {
  ALL_VIBES,
  REGIONS,
  type CulturalRegion,
  type FilterState,
  type GenderFilter,
  type NameVibe,
  type PersistedState,
  type ShortlistEntry,
  type SwipeAction,
} from '../types';

const VALID_GENDERS = new Set<GenderFilter>(['all', 'girl', 'boy', 'unisex']);
const VALID_LENGTHS = new Set<FilterState['length']>(['all', 'short', 'medium', 'long']);
const VALID_REGIONS = new Set<CulturalRegion>(REGIONS.map((r) => r.id));
const VALID_VIBES = new Set<NameVibe>(ALL_VIBES);
const VALID_DECISIONS = new Set<SwipeAction['decision']>(['like', 'pass', 'super']);
const MAX_SURNAME_LENGTH = 32;
const MAX_NOTE_LENGTH = 140;

export const DEFAULT_FILTERS: FilterState = {
  gender: 'all',
  regions: [],
  vibes: [],
  letter: '',
  length: 'all',
};

export const DEFAULT_STATE: PersistedState = {
  version: 1,
  hasOnboarded: false,
  surname: '',
  filters: DEFAULT_FILTERS,
  shortlist: {},
  passedIds: [],
  history: [],
};

export function sanitizePersistedState(raw: unknown): PersistedState {
  if (!raw || typeof raw !== 'object') return DEFAULT_STATE;
  const parsed = raw as Partial<PersistedState>;

  const rawGender = parsed.filters?.gender;
  const rawLength = parsed.filters?.length;
  const rawLetter =
    typeof parsed.filters?.letter === 'string' ? parsed.filters.letter.trim().toUpperCase() : '';

  const mergedFilters: FilterState = {
    gender: rawGender && VALID_GENDERS.has(rawGender) ? rawGender : 'all',
    regions: Array.isArray(parsed.filters?.regions)
      ? Array.from(
          new Set(
            parsed.filters.regions.filter((r): r is CulturalRegion => VALID_REGIONS.has(r)),
          ),
        )
      : [],
    vibes: Array.isArray(parsed.filters?.vibes)
      ? Array.from(
          new Set(parsed.filters.vibes.filter((v): v is NameVibe => VALID_VIBES.has(v))),
        )
      : [],
    letter: /^[A-Z]$/.test(rawLetter) ? rawLetter : '',
    length: rawLength && VALID_LENGTHS.has(rawLength) ? rawLength : 'all',
  };

  const validShortlist: Record<string, ShortlistEntry> = Object.create(null);
  if (parsed.shortlist && typeof parsed.shortlist === 'object') {
    for (const [id, entry] of Object.entries(parsed.shortlist)) {
      if (NAMES_BY_ID.has(id) && entry && typeof entry === 'object') {
        const cleanNote =
          typeof entry.note === 'string' ? entry.note.slice(0, MAX_NOTE_LENGTH) : undefined;
        validShortlist[id] = {
          id,
          addedAt:
            typeof entry.addedAt === 'number' && Number.isFinite(entry.addedAt)
              ? entry.addedAt
              : Date.now(),
          superLiked: Boolean(entry.superLiked),
          ...(cleanNote ? { note: cleanNote } : {}),
        };
      }
    }
  }

  const validPassed = Array.isArray(parsed.passedIds)
    ? Array.from(
        new Set(
          parsed.passedIds.filter(
            (id): id is string =>
              typeof id === 'string' && NAMES_BY_ID.has(id) && !validShortlist[id],
          ),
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
    surname:
      typeof parsed.surname === 'string' ? parsed.surname.slice(0, MAX_SURNAME_LENGTH) : '',
    filters: mergedFilters,
    shortlist: { ...validShortlist },
    passedIds: validPassed,
    history: validHistory,
    ...(validPartnerList ? { partnerList: validPartnerList } : {}),
  };
}

export function hasNonDefaultFilters(filters: FilterState): boolean {
  return (
    filters.gender !== 'all' ||
    filters.regions.length > 0 ||
    filters.vibes.length > 0 ||
    filters.letter !== '' ||
    filters.length !== 'all'
  );
}

export function hasMeaningfulState(state: PersistedState): boolean {
  return (
    Object.keys(state.shortlist).length > 0 ||
    state.passedIds.length > 0 ||
    state.history.length > 0 ||
    state.surname.trim().length > 0 ||
    Boolean(state.partnerList && state.partnerList.ids.length > 0) ||
    hasNonDefaultFilters(state.filters)
  );
}

/**
 * Deterministically merges local browser state with cloud account state.
 * Designed for sign-in hydration and optimistic concurrency conflict recovery.
 */
export function mergePersistedStates(
  local: PersistedState,
  remote: PersistedState,
): PersistedState {
  const mergedShortlist: Record<string, ShortlistEntry> = {};
  const allShortlistIds = new Set([
    ...Object.keys(remote.shortlist),
    ...Object.keys(local.shortlist),
  ]);

  for (const id of allShortlistIds) {
    const a = remote.shortlist[id];
    const b = local.shortlist[id];
    if (a && b) {
      const bIsNewer = b.addedAt >= a.addedAt;
      const noteA = a.note?.trim() ?? '';
      const noteB = b.note?.trim() ?? '';
      const note = noteA && noteB ? (bIsNewer ? noteB : noteA) : noteB || noteA || undefined;
      mergedShortlist[id] = {
        id,
        addedAt: Math.max(a.addedAt, b.addedAt),
        superLiked: a.superLiked || b.superLiked,
        ...(note ? { note } : {}),
      };
    } else if (b) {
      mergedShortlist[id] = b;
    } else if (a) {
      mergedShortlist[id] = a;
    }
  }

  const passedSet = new Set<string>();
  for (const id of remote.passedIds) {
    if (!mergedShortlist[id]) passedSet.add(id);
  }
  for (const id of local.passedIds) {
    if (!mergedShortlist[id]) passedSet.add(id);
  }

  const seenHistory = new Set<string>();
  const combinedHistory = [...remote.history, ...local.history]
    .sort((a, b) => a.timestamp - b.timestamp)
    .filter((entry) => {
      const key = `${entry.id}:${entry.decision}:${entry.timestamp}`;
      if (seenHistory.has(key)) return false;
      seenHistory.add(key);
      return true;
    })
    .slice(-80);

  let partnerList = remote.partnerList;
  if (local.partnerList && remote.partnerList) {
    partnerList =
      local.partnerList.importedAt >= remote.partnerList.importedAt
        ? local.partnerList
        : remote.partnerList;
  } else if (local.partnerList) {
    partnerList = local.partnerList;
  }

  const remoteHasFilters = hasNonDefaultFilters(remote.filters);
  const localHasFilters = hasNonDefaultFilters(local.filters);
  const filters =
    remote.hasOnboarded && (remoteHasFilters || !localHasFilters)
      ? remote.filters
      : local.filters;

  return {
    version: 1,
    hasOnboarded: local.hasOnboarded || remote.hasOnboarded,
    surname: local.surname.trim() || remote.surname.trim(),
    filters,
    shortlist: mergedShortlist,
    passedIds: Array.from(passedSet),
    history: combinedHistory,
    ...(partnerList ? { partnerList } : {}),
  };
}
