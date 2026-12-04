import { useMemo, useState } from 'react';
import { Globe2, Heart, Search, Volume2, X } from 'lucide-react';
import { ALL_NAMES, DISTINCT_ORIGINS_COUNT } from '../data/names';
import { REGIONS, type BabyName, type CulturalRegion, type GenderFilter, type ShortlistEntry } from '../types';
import { canSpeak, speakName } from '../utils/speech';

interface ExploreViewProps {
  shortlist: Record<string, ShortlistEntry>;
  surname: string;
  onToggleShortlist: (id: string) => void;
}

const REGION_META_MAP = new Map(REGIONS.map((r) => [r.id, r]));

const QUICK_MEANING_PROMPTS = [
  'Light',
  'Star',
  'Ocean',
  'Moon',
  'Joy',
  'Peace',
  'Flower',
  'Brave',
  'Sun',
  'Wisdom',
];

const GENDER_BADGE: Record<BabyName['gender'], string> = {
  girl: 'bg-[#FDF0F0] text-[#A23D43]',
  boy: 'bg-[#EEF5F9] text-[#29536B]',
  unisex: 'bg-[#EFF6F1] text-[#2F5D3D]',
};

export function ExploreView({ shortlist, surname, onToggleShortlist }: ExploreViewProps) {
  const [query, setQuery] = useState('');
  const [gender, setGender] = useState<GenderFilter>('all');
  const [region, setRegion] = useState<CulturalRegion | 'all'>('all');
  const [visibleCount, setVisibleCount] = useState(60);

  const speechAvailable = canSpeak();
  const cleanSurname = surname.trim();

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_NAMES.filter((item) => {
      if (gender !== 'all' && item.gender !== gender) return false;
      if (region !== 'all' && item.region !== region) return false;
      if (q) {
        const hay = `${item.name} ${item.origin} ${item.meaning} ${item.vibes.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => a.name.localeCompare(b.name));
  }, [query, gender, region]);

  const displayed = matches.slice(0, visibleCount);

  return (
    <div className="mx-auto w-full max-w-5xl flex-1 px-4 pt-6 pb-28 sm:px-6 sm:pb-14">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-[#1F1C19]">
            Explore Global Names
          </h1>
          <p className="mt-1 text-sm text-[#6E655D]">
            Search {ALL_NAMES.length.toLocaleString()} names across {DISTINCT_ORIGINS_COUNT}+ cultures by name, heritage, or meaning.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7A7065]">
          <Globe2 className="h-3.5 w-3.5" />
          {matches.length.toLocaleString()} {matches.length === 1 ? 'result' : 'results'}
        </span>
      </div>

      {/* Search + Controls */}
      <div className="mt-5 space-y-3">
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#9B8F83]" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleCount(60);
              }}
              placeholder='Search by name, culture, or meaning (e.g. "moon", "Japanese", "peace")...'
              className="w-full rounded-2xl border border-[#E3D9CB] bg-white py-3 pr-10 pl-10 text-sm text-[#1F1C19] placeholder:text-[#A4988C] focus:border-[#E06354] focus:outline-none focus:ring-2 focus:ring-[#E06354]/15"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-3 -translate-y-1/2 text-[#9B8F83] hover:text-[#1F1C19] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex gap-2">
            <select
              aria-label="Filter by gender"
              value={gender}
              onChange={(e) => {
                setGender(e.target.value as GenderFilter);
                setVisibleCount(60);
              }}
              className="rounded-2xl border border-[#E3D9CB] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#4E463F] focus:border-[#E06354] focus:outline-none cursor-pointer"
            >
              <option value="all">All Genders</option>
              <option value="girl">Girl</option>
              <option value="boy">Boy</option>
              <option value="unisex">Unisex</option>
            </select>

            <select
              aria-label="Filter by cultural region"
              value={region}
              onChange={(e) => {
                setRegion(e.target.value as CulturalRegion | 'all');
                setVisibleCount(60);
              }}
              className="flex-1 rounded-2xl border border-[#E3D9CB] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#4E463F] focus:border-[#E06354] focus:outline-none sm:w-48 cursor-pointer"
            >
              <option value="all">All Cultures</option>
              {REGIONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Quick meaning inspiration chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] font-semibold text-[#94887B]">Try meaning:</span>
          {QUICK_MEANING_PROMPTS.map((word) => {
            const active = query.toLowerCase() === word.toLowerCase();
            return (
              <button
                key={word}
                type="button"
                onClick={() => {
                  setQuery(active ? '' : word);
                  setVisibleCount(60);
                }}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-all cursor-pointer ${
                  active
                    ? 'bg-[#E06354] text-white'
                    : 'border border-[#E7DFD3] bg-white text-[#5F554C] hover:border-[#CBBDAE]'
                }`}
              >
                {word}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results Grid */}
      {displayed.length === 0 ? (
        <div className="mt-10 rounded-3xl border border-[#EAE2D6] bg-white/80 p-10 text-center">
          <p className="font-serif text-lg font-semibold text-[#1F1C19]">
            No names found for “{query}”
          </p>
          <p className="mt-1 text-xs text-[#7A7065]">
            Try a different meaning keyword, culture, or gender filter.
          </p>
        </div>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {displayed.map((item) => {
              const saved = Boolean(shortlist[item.id]);
              const regionMeta = REGION_META_MAP.get(item.region);

              return (
                <div
                  key={item.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#EAE2D6] bg-white p-4 transition-all hover:border-[#D7C9B6] hover:shadow-sm"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-serif text-xl font-semibold text-[#1F1C19]">
                          {item.name}
                          {cleanSurname && (
                            <span className="ml-1 text-base font-normal italic text-[#94887B]">
                              {cleanSurname}
                            </span>
                          )}
                        </h3>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#7D7267]">
                          <span>/{item.pronunciation}/</span>
                          {speechAvailable && (
                            <button
                              type="button"
                              onClick={() => speakName(item.name)}
                              aria-label={`Pronounce ${item.name}`}
                              className="inline-flex h-5 w-5 items-center justify-center rounded-full hover:bg-[#F3ECE2] hover:text-[#1F1C19] cursor-pointer"
                            >
                              <Volume2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onToggleShortlist(item.id)}
                        aria-label={saved ? `Remove ${item.name} from shortlist` : `Add ${item.name} to shortlist`}
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-all cursor-pointer ${
                          saved
                            ? 'border-[#E06354] bg-[#E06354] text-white shadow-xs'
                            : 'border-[#E8DFD3] bg-[#FAF7F2] text-[#A2968A] hover:border-[#E06354] hover:text-[#E06354]'
                        }`}
                      >
                        <Heart className={`h-4 w-4 ${saved ? 'fill-current' : ''}`} />
                      </button>
                    </div>

                    <p className="mt-2.5 text-xs leading-relaxed text-[#423B35]">
                      “{item.meaning}”
                    </p>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5 border-t border-[#F4EDE3] pt-2.5">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#5E544B]">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: regionMeta?.accent ?? '#E06354' }}
                      />
                      {item.origin}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${GENDER_BADGE[item.gender]}`}
                    >
                      {item.gender}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {visibleCount < matches.length && (
            <div className="mt-6 text-center">
              <button
                type="button"
                onClick={() => setVisibleCount((n) => n + 60)}
                className="rounded-2xl border border-[#DFD5C7] bg-white px-6 py-2.5 text-xs font-semibold text-[#1F1C19] shadow-2xs hover:bg-[#FAF7F2] cursor-pointer"
              >
                Load More ({(matches.length - visibleCount).toLocaleString()} remaining)
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
