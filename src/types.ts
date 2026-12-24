export type Gender = 'girl' | 'boy' | 'unisex';

export type GenderFilter = 'all' | 'girl' | 'boy' | 'unisex';

export type CulturalRegion =
  | 'everyday-classic'
  | 'east-southeast-asian'
  | 'south-asian'
  | 'middle-eastern-central-asian'
  | 'african'
  | 'celtic-british'
  | 'mediterranean'
  | 'nordic-germanic'
  | 'european'
  | 'americas-indigenous'
  | 'oceanic-pacific';

export type NameVibe =
  | 'Nature'
  | 'Celestial'
  | 'Classic'
  | 'Virtue'
  | 'Mythology'
  | 'Royal'
  | 'Modern'
  | 'Water'
  | 'Light'
  | 'Strength'
  | 'Joy'
  | 'Botanical';

export type RawGender = 'g' | 'b' | 'u';

export type RawNameTuple = readonly [
  name: string,
  gender: RawGender,
  origin: string,
  meaning: string,
  pronunciation: string,
  vibes: readonly NameVibe[],
];

export interface BabyName {
  id: string;
  name: string;
  gender: Gender;
  origin: string;
  region: CulturalRegion;
  meaning: string;
  pronunciation: string;
  vibes: NameVibe[];
  syllables: number;
}

export interface ShortlistEntry {
  id: string;
  addedAt: number;
  superLiked: boolean;
}

export interface SwipeAction {
  id: string;
  decision: 'like' | 'pass' | 'super';
  timestamp: number;
}

export interface FilterState {
  gender: GenderFilter;
  regions: CulturalRegion[]; // empty means all regions
  letters: string[]; // empty means all letters
}

/** What the server tells each person about a blind session. Nothing else about the partner is ever sent. */
export interface PartnerSessionStatus {
  partnerJoined: boolean;
  /** Names both people have shortlisted. */
  matches: string[];
}

/** A blind session with a partner, as remembered by one of the two people in it. */
export interface PartnerSession {
  id: string;
  /** This person's own key to the session. */
  token: string;
  /** Goes in the invite link. Only the person who started the session has it, until their partner joins. */
  invite?: string;
  startedAt: number;
  partnerJoined: boolean;
  matchIds: string[];
}

export interface PersistedState {
  version: number;
  hasOnboarded: boolean;
  surname: string;
  filters: FilterState;
  shortlist: Record<string, ShortlistEntry>;
  passedIds: string[];
  history: SwipeAction[];
  partnerList?: {
    label: string;
    ids: string[];
    importedAt: number;
  };
  partnerSession?: PartnerSession;
}

export interface PasskeySummary {
  id: string;
  label: string;
  deviceType: string;
  backedUp: boolean;
  createdAt: number;
  lastUsedAt: number | null;
}

export interface AccountUser {
  id: string;
  displayName: string;
  email: string | null;
  hasGoogle: boolean;
  passkeys: PasskeySummary[];
  createdAt: number;
}

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export interface RegionMeta {
  id: CulturalRegion;
  label: string;
  shortLabel: string;
  examples: string;
}

export const REGIONS: RegionMeta[] = [
  {
    id: 'everyday-classic',
    label: 'Everyday & Classic',
    shortLabel: 'Everyday & Classic',
    examples: 'Mike, Aaron, Jack, Emily, Olivia, Noah, Grace, James',
  },
  {
    id: 'east-southeast-asian',
    label: 'East & Southeast Asian',
    shortLabel: 'East & SE Asian',
    examples: 'Japanese, Chinese, Korean, Vietnamese, Thai, Filipino',
  },
  {
    id: 'south-asian',
    label: 'South Asian',
    shortLabel: 'South Asian',
    examples: 'Sanskrit, Hindi, Tamil, Punjabi, Bengali, Nepali, Urdu',
  },
  {
    id: 'middle-eastern-central-asian',
    label: 'Middle Eastern & Central Asian',
    shortLabel: 'Middle Eastern',
    examples: 'Arabic, Persian, Hebrew, Turkish, Kurdish, Armenian',
  },
  {
    id: 'african',
    label: 'African',
    shortLabel: 'African',
    examples: 'Yoruba, Igbo, Swahili, Akan, Zulu, Amharic, Amazigh',
  },
  {
    id: 'celtic-british',
    label: 'Celtic & British',
    shortLabel: 'Celtic & British',
    examples: 'Irish, Scottish, Welsh, English, Cornish',
  },
  {
    id: 'mediterranean',
    label: 'Mediterranean',
    shortLabel: 'Mediterranean',
    examples: 'Greek, Italian, Spanish, Portuguese, Catalan, Basque',
  },
  {
    id: 'nordic-germanic',
    label: 'Nordic & Germanic',
    shortLabel: 'Nordic & Germanic',
    examples: 'Norse, Swedish, Norwegian, Icelandic, Finnish, German, Dutch',
  },
  {
    id: 'european',
    label: 'Western & Eastern European',
    shortLabel: 'European',
    examples: 'French, Polish, Slavic, Ukrainian, Hungarian, Georgian',
  },
  {
    id: 'americas-indigenous',
    label: 'Americas & Indigenous',
    shortLabel: 'Americas',
    examples: 'Nahuatl, Mayan, Quechua, Cherokee, Lakota, Navajo, Tupi',
  },
  {
    id: 'oceanic-pacific',
    label: 'Oceanic & Pacific',
    shortLabel: 'Oceanic & Pacific',
    examples: 'Hawaiian, Māori, Samoan, Tahitian, Tongan, Australian',
  },
];

export const ALL_VIBES: NameVibe[] = [
  'Nature',
  'Celestial',
  'Classic',
  'Virtue',
  'Mythology',
  'Royal',
  'Modern',
  'Water',
  'Light',
  'Strength',
  'Joy',
  'Botanical',
];
