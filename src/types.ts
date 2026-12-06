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
  note?: string;
}

export interface SwipeAction {
  id: string;
  decision: 'like' | 'pass' | 'super';
  timestamp: number;
}

export interface FilterState {
  gender: GenderFilter;
  regions: CulturalRegion[]; // empty means all regions
  vibes: NameVibe[]; // empty means all vibes
  letter: string; // '' means all letters
  length: 'all' | 'short' | 'medium' | 'long'; // short <=4, medium 5-7, long >=8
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
  accent: string;
  examples: string;
}

export const REGIONS: RegionMeta[] = [
  {
    id: 'everyday-classic',
    label: 'Everyday & Classic',
    shortLabel: 'Everyday & Classic',
    accent: '#D96B52',
    examples: 'Mike, Aaron, Jack, Emily, Olivia, Noah, Grace, James',
  },
  {
    id: 'east-southeast-asian',
    label: 'East & Southeast Asian',
    shortLabel: 'East & SE Asian',
    accent: '#C95D63',
    examples: 'Japanese, Chinese, Korean, Vietnamese, Thai, Filipino',
  },
  {
    id: 'south-asian',
    label: 'South Asian',
    shortLabel: 'South Asian',
    accent: '#D4832A',
    examples: 'Sanskrit, Hindi, Tamil, Punjabi, Bengali, Nepali, Urdu',
  },
  {
    id: 'middle-eastern-central-asian',
    label: 'Middle Eastern & Central Asian',
    shortLabel: 'Middle Eastern',
    accent: '#B86B43',
    examples: 'Arabic, Persian, Hebrew, Turkish, Kurdish, Armenian',
  },
  {
    id: 'african',
    label: 'African',
    shortLabel: 'African',
    accent: '#9C5E35',
    examples: 'Yoruba, Igbo, Swahili, Akan, Zulu, Amharic, Amazigh',
  },
  {
    id: 'celtic-british',
    label: 'Celtic & British',
    shortLabel: 'Celtic & British',
    accent: '#3F7D58',
    examples: 'Irish, Scottish, Welsh, English, Cornish',
  },
  {
    id: 'mediterranean',
    label: 'Mediterranean',
    shortLabel: 'Mediterranean',
    accent: '#3B6E8C',
    examples: 'Greek, Italian, Spanish, Portuguese, Catalan, Basque',
  },
  {
    id: 'nordic-germanic',
    label: 'Nordic & Germanic',
    shortLabel: 'Nordic & Germanic',
    accent: '#4E6B8A',
    examples: 'Norse, Swedish, Norwegian, Icelandic, Finnish, German, Dutch',
  },
  {
    id: 'european',
    label: 'Western & Eastern European',
    shortLabel: 'European',
    accent: '#7A5C88',
    examples: 'French, Polish, Slavic, Ukrainian, Hungarian, Georgian',
  },
  {
    id: 'americas-indigenous',
    label: 'Americas & Indigenous',
    shortLabel: 'Americas',
    accent: '#A85549',
    examples: 'Nahuatl, Mayan, Quechua, Cherokee, Lakota, Navajo, Tupi',
  },
  {
    id: 'oceanic-pacific',
    label: 'Oceanic & Pacific',
    shortLabel: 'Oceanic & Pacific',
    accent: '#2F7D82',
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
