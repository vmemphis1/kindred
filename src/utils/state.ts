import { NAMES_BY_ID } from '../data/names';
import {
  REGIONS,
  type CulturalRegion,
  type FilterState,
  type GenderFilter,
  type PartnerSession,
  type PersistedState,
  type ShortlistEntry,
  type SwipeAction,
} from '../types';

const VALID_GENDERS = new Set<GenderFilter>(['all', 'girl', 'boy', 'unisex']);
const VALID_REGIONS = new Set<CulturalRegion>(REGIONS.map((r) => r.id));
const VALID_DECISIONS = new Set<SwipeAction['decision']>(['like', 'pass', 'super']);
const MAX_SURNAME_LENGTH = 32;

/** The random codes of a blind session. The server makes the ID and the invite, and each app its own token. */
export const PARTNER_SESSION_FORMAT = {
  id: /^[0-9a-f]{24}$/,
  invite: /^[0-9a-f]{32}$/,
  token: /^[0-9a-f]{64}$/,
};

export const DEFAULT_FILTERS: FilterState = {
  gender: 'all',
  regions: [],
  letters: [],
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

function sanitizePartnerSession(raw: unknown): PartnerSession | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const { id, token, invite, startedAt, partnerJoined, matchIds } = raw as Partial<PartnerSession>;
  if (typeof id !== 'string' || !PARTNER_SESSION_FORMAT.id.test(id)) return undefined;
  if (typeof token !== 'string' || !PARTNER_SESSION_FORMAT.token.test(token)) return undefined;
  if (typeof startedAt !== 'number' || !Number.isFinite(startedAt)) return undefined;

  const canInvite =
    !partnerJoined && typeof invite === 'string' && PARTNER_SESSION_FORMAT.invite.test(invite);
  return {
    id,
    token,
    ...(canInvite ? { invite } : {}),
    startedAt,
    partnerJoined: Boolean(partnerJoined),
    matchIds: Array.isArray(matchIds)
      ? Array.from(new Set(matchIds.filter((name) => typeof name === 'string' && NAMES_BY_ID.has(name))))
      : [],
  };
}

export function sanitizePersistedState(raw: unknown): PersistedState {
  if (!raw || typeof raw !== 'object') return DEFAULT_STATE;
  const parsed = raw as Partial<PersistedState>;

  const rawFilters = parsed.filters as
    | (Partial<FilterState> & { letter?: unknown })
    | undefined;
  const rawGender = rawFilters?.gender;

  let normalizedLetters: string[] = [];
  if (Array.isArray(rawFilters?.letters)) {
    normalizedLetters = Array.from(
      new Set(
        rawFilters.letters
          .filter((l): l is string => typeof l === 'string')
          .map((l) => l.trim().toUpperCase())
          .filter((l) => /^[A-Z]$/.test(l)),
      ),
    ).sort();
  } else if (typeof rawFilters?.letter === 'string') {
    const legacyLetter = rawFilters.letter.trim().toUpperCase();
    if (/^[A-Z]$/.test(legacyLetter)) {
      normalizedLetters = [legacyLetter];
    }
  }

  const mergedFilters: FilterState = {
    gender: rawGender && VALID_GENDERS.has(rawGender) ? rawGender : 'all',
    regions: Array.isArray(rawFilters?.regions)
      ? Array.from(
          new Set(
            rawFilters.regions.filter((r): r is CulturalRegion => VALID_REGIONS.has(r)),
          ),
        )
      : [],
    letters: normalizedLetters,
  };

  const validShortlist: Record<string, ShortlistEntry> = Object.create(null);
  if (parsed.shortlist && typeof parsed.shortlist === 'object') {
    for (const [id, entry] of Object.entries(parsed.shortlist)) {
      if (NAMES_BY_ID.has(id) && entry && typeof entry === 'object') {
        validShortlist[id] = {
          id,
          addedAt:
            typeof entry.addedAt === 'number' && Number.isFinite(entry.addedAt)
              ? entry.addedAt
              : Date.now(),
          superLiked: Boolean(entry.superLiked),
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

  const validPartnerSession = sanitizePartnerSession(parsed.partnerSession);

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
    ...(validPartnerSession ? { partnerSession: validPartnerSession } : {}),
  };
}

export function hasNonDefaultFilters(filters: FilterState): boolean {
  return (
    filters.gender !== 'all' ||
    filters.regions.length > 0 ||
    filters.letters.length > 0
  );
}

export function hasMeaningfulState(state: PersistedState): boolean {
  return (
    Object.keys(state.shortlist).length > 0 ||
    state.passedIds.length > 0 ||
    state.history.length > 0 ||
    state.surname.trim().length > 0 ||
    Boolean(state.partnerList && state.partnerList.ids.length > 0) ||
    Boolean(state.partnerSession) ||
    hasNonDefaultFilters(state.filters)
  );
}

function mergePartnerSessions(
  local: PartnerSession | undefined,
  remote: PartnerSession | undefined,
): PartnerSession | undefined {
  if (!local || !remote) return local ?? remote;
  if (local.id === remote.id) return remote.partnerJoined && !local.partnerJoined ? remote : local;
  return local.startedAt >= remote.startedAt ? local : remote;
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
      mergedShortlist[id] = {
        id,
        addedAt: Math.max(a.addedAt, b.addedAt),
        superLiked: a.superLiked || b.superLiked,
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

  // Being in a blind session means not having the partner's list.
  const partnerSession = mergePartnerSessions(local.partnerSession, remote.partnerSession);
  if (partnerSession) partnerList = undefined;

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
    ...(partnerSession ? { partnerSession } : {}),
  };
}
