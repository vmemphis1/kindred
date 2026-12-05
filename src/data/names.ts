import type { BabyName, CulturalRegion, Gender, NameVibe, RawGender, RawNameTuple } from '../types';
import { EVERYDAY_CLASSIC_NAMES } from './regions/everyday-classic';
import { EAST_SOUTHEAST_ASIAN_NAMES } from './regions/east-southeast-asian';
import { SOUTH_ASIAN_NAMES } from './regions/south-asian';
import { MIDDLE_EASTERN_CENTRAL_ASIAN_NAMES } from './regions/middle-eastern-central-asian';
import { AFRICAN_NAMES } from './regions/african';
import { CELTIC_BRITISH_NAMES } from './regions/celtic-british';
import { MEDITERRANEAN_NAMES } from './regions/mediterranean';
import { NORDIC_GERMANIC_NAMES } from './regions/nordic-germanic';
import { EUROPEAN_NAMES } from './regions/european';
import { AMERICAS_INDIGENOUS_NAMES } from './regions/americas-indigenous';
import { OCEANIC_PACIFIC_NAMES } from './regions/oceanic-pacific';

const REGION_BUNDLES: readonly [CulturalRegion, readonly RawNameTuple[]][] = [
  ['everyday-classic', EVERYDAY_CLASSIC_NAMES],
  ['east-southeast-asian', EAST_SOUTHEAST_ASIAN_NAMES],
  ['south-asian', SOUTH_ASIAN_NAMES],
  ['middle-eastern-central-asian', MIDDLE_EASTERN_CENTRAL_ASIAN_NAMES],
  ['african', AFRICAN_NAMES],
  ['celtic-british', CELTIC_BRITISH_NAMES],
  ['mediterranean', MEDITERRANEAN_NAMES],
  ['nordic-germanic', NORDIC_GERMANIC_NAMES],
  ['european', EUROPEAN_NAMES],
  ['americas-indigenous', AMERICAS_INDIGENOUS_NAMES],
  ['oceanic-pacific', OCEANIC_PACIFIC_NAMES],
];

function mapGender(g: RawGender): Gender {
  if (g === 'g') return 'girl';
  if (g === 'b') return 'boy';
  return 'unisex';
}

function slugify(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function estimateSyllables(pronunciation: string, fallbackName: string): number {
  const clean = pronunciation.trim();
  if (clean) {
    const parts = clean.split(/[-\s·]+/).filter(Boolean);
    if (parts.length > 0 && parts.length <= 7) {
      return parts.length;
    }
  }
  const vowels = fallbackName.toLowerCase().match(/[aeiouy]+/g);
  return Math.max(1, vowels ? vowels.length : 1);
}

function buildDataset(): BabyName[] {
  const bySlug = new Map<string, BabyName>();

  for (const [region, tuples] of REGION_BUNDLES) {
    for (const [rawName, rawGender, rawOrigin, rawMeaning, rawPronunciation, rawVibes] of tuples) {
      const name = rawName.trim();
      if (!name) continue;
      const slug = slugify(name);
      if (!slug) continue;

      const gender = mapGender(rawGender);
      const origin = rawOrigin.trim();
      const meaning = rawMeaning.trim().replace(/\.$/, '');
      const pronunciation = rawPronunciation.trim();
      const vibes = Array.from(new Set(rawVibes)) as NameVibe[];

      const existing = bySlug.get(slug);
      if (existing) {
        // Cross-cultural name: enrich the existing card rather than duplicating it in the swipe deck
        if (!existing.origin.toLowerCase().includes(origin.toLowerCase())) {
          existing.origin = `${existing.origin} · ${origin}`;
        }
        if (
          meaning &&
          !existing.meaning.toLowerCase().includes(meaning.toLowerCase().slice(0, 14)) &&
          existing.meaning.length < 95
        ) {
          existing.meaning = `${existing.meaning}; also ${meaning.charAt(0).toLowerCase()}${meaning.slice(1)} (${origin})`;
        }
        if (existing.gender !== gender) {
          existing.gender = 'unisex';
        }
        for (const v of vibes) {
          if (!existing.vibes.includes(v) && existing.vibes.length < 3) {
            existing.vibes.push(v);
          }
        }
      } else {
        bySlug.set(slug, {
          id: slug,
          name,
          gender,
          origin,
          region,
          meaning,
          pronunciation,
          vibes,
          syllables: estimateSyllables(pronunciation, name),
        });
      }
    }
  }

  return Array.from(bySlug.values());
}

/**
 * Deterministically interleave names across all 10 cultural regions using a stable
 * PRNG so the swipe deck feels fresh, global, and balanced right from card #1.
 */
function buildInterleavedOrder(names: BabyName[]): BabyName[] {
  const buckets = new Map<CulturalRegion, BabyName[]>();
  for (const n of names) {
    const arr = buckets.get(n.region) ?? [];
    arr.push(n);
    buckets.set(n.region, arr);
  }

  // Deterministic Mulberry32 shuffle within each region
  let seed = 20261204;
  const rand = () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  for (const arr of buckets.values()) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
  }

  const regionKeys = Array.from(buckets.keys());
  const result: BabyName[] = [];
  let added = true;
  let round = 0;

  while (added) {
    added = false;
    // Rotate starting region each round for natural variety; give everyday-classic 2 pulls/round so common favorites blend evenly throughout
    for (let k = 0; k < regionKeys.length; k++) {
      const region = regionKeys[(k + round * 3) % regionKeys.length];
      const bucket = buckets.get(region);
      const pulls = region === 'everyday-classic' ? 2 : 1;
      for (let p = 0; p < pulls; p++) {
        if (bucket && bucket.length > 0) {
          const next = bucket.pop();
          if (next) {
            result.push(next);
            added = true;
          }
        }
      }
    }
    round++;
  }

  return result;
}

const RAW_BUILT = buildDataset();
export const ALL_NAMES: BabyName[] = buildInterleavedOrder(RAW_BUILT);

// Stable alphabetical index used for compact zero-login partner share links
export const SORTED_IDS: string[] = RAW_BUILT.map((n) => n.id).sort();

export const NAMES_BY_ID: Map<string, BabyName> = new Map(ALL_NAMES.map((n) => [n.id, n]));

export const REGION_COUNTS: Record<CulturalRegion, number> = ALL_NAMES.reduce(
  (acc, item) => {
    acc[item.region] = (acc[item.region] ?? 0) + 1;
    return acc;
  },
  {} as Record<CulturalRegion, number>,
);

export const DISTINCT_ORIGINS_COUNT: number = new Set(
  ALL_NAMES.flatMap((n) => n.origin.split('·').map((s) => s.trim())),
).size;
