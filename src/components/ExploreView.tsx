import { useMemo, useState } from 'react';
import { Globe2, Heart, Search, X } from 'lucide-react';
import { ALL_NAMES } from '../data/names';
import { REGIONS, type BabyName, type CulturalRegion, type GenderFilter, type ShortlistEntry } from '../types';
import { PronounceButton } from './PronounceButton';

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
  girl: 'bg-[#FDF0F0] text-[#A23D43] dark:bg-[#C95D63]/18 dark:text-[#F09EA3]',
  boy: 'bg-[#EEF5F9] text-[#29536B] dark:bg-[#4A89AD]/20 dark:text-[#93C7E6]',
  unisex: 'bg-[#EFF6F1] text-[#2F5D3D] dark:bg-[#4A7C59]/22 dark:text-[#9BD1AB]',
};

export function ExploreView({ shortlist, surname, onToggleShortlist }: ExploreViewProps) {
  const [query, setQuery] = useState('');
  const [gender, setGender] = useState<GenderFilter>('all');
  const [region, setRegion] = useState<CulturalRegion | 'all'>('all');
  const [visibleCount, setVisibleCount] = useState(60);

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
    <div className="mx-auto w-full max-w-5xl flex-1 px-3.5 pt-4 pb-24 sm:px-6 sm:pt-6 sm:pb-14">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-[#1F1C19] dark:text-[#F4EFE9]">
            Explore Global Names
          </h1>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7A7065] dark:text-[#A99E93]">
          <Globe2 className="h-3.5 w-3.5" />
          {matches.length.toLocaleString()} {matches.length === 1 ? 'result' : 'results'}
        </span>
      </div>

      {/* Search + Controls */}
      <div className="mt-5 space-y-3">
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#9B8F83] dark:text-[#8E8378]" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleCount(60);
              }}
              onKeyDown={(e) => {
                // Results update as you type, so Enter just closes the keyboard
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                  e.currentTarget.blur();
                }
              }}
              enterKeyHint="search"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              aria-label="Search names"
              placeholder='Search by name, culture, or meaning'
              className={`w-full rounded-2xl border border-[#E3D9CB] bg-white py-3 pl-10 text-sm text-[#1F1C19] placeholder:text-[#A4988C] focus:border-[#E06354] focus:outline-none focus:ring-2 focus:ring-[#E06354]/15 dark:border-[#362F2A] dark:bg-[#211D1A] dark:text-[#F4EFE9] dark:placeholder:text-[#8E8378] dark:focus:border-[#F07C6E] dark:focus:ring-[#F07C6E]/20 ${
                query ? 'pr-10' : 'pr-4'
              }`}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-3 -translate-y-1/2 text-[#9B8F83] hover:text-[#1F1C19] dark:text-[#8E8378] dark:hover:text-[#F4EFE9] cursor-pointer"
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
              className="min-w-0 flex-1 rounded-2xl border border-[#E3D9CB] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#4E463F] focus:border-[#E06354] focus:outline-none sm:flex-none dark:border-[#362F2A] dark:bg-[#211D1A] dark:text-[#DDD4CA] dark:focus:border-[#F07C6E] cursor-pointer"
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
              className="min-w-0 flex-1 rounded-2xl border border-[#E3D9CB] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#4E463F] focus:border-[#E06354] focus:outline-none sm:w-48 sm:flex-none dark:border-[#362F2A] dark:bg-[#211D1A] dark:text-[#DDD4CA] dark:focus:border-[#F07C6E] cursor-pointer"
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
          <span className="mr-1 text-[11px] font-semibold text-[#94887B] dark:text-[#9D9185]">Try meaning:</span>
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
                    : 'border border-[#E7DFD3] bg-white text-[#5F554C] hover:border-[#CBBDAE] dark:border-[#362F2A] dark:bg-[#211D1A] dark:text-[#CFC5BA] dark:hover:border-[#524840]'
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
        <div className="mt-10 rounded-3xl border border-[#EAE2D6] bg-white/80 p-10 text-center dark:border-[#362F2A] dark:bg-[#211D1A]/85">
          <p className="font-serif text-lg font-semibold text-[#1F1C19] dark:text-[#F4EFE9]">
            No names found for “{query}”
          </p>
          <p className="mt-1 text-xs text-[#7A7065] dark:text-[#A99E93]">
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
                  className="flex flex-col justify-between rounded-2xl border border-[#EAE2D6] bg-white p-4 transition-all hover:border-[#D7C9B6] hover:shadow-sm dark:border-[#362F2A] dark:bg-[#211D1A] dark:hover:border-[#524840] dark:hover:shadow-black/30"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-serif text-xl font-semibold text-[#1F1C19] dark:text-[#F4EFE9]">
                          {item.name}
                          {cleanSurname && (
                            <span className="ml-1 text-base font-medium text-[#94887B] dark:text-[#9D9185]">
                              {cleanSurname}
                            </span>
                          )}
                        </h3>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#7D7267] dark:text-[#A99E93]">
                          <PronounceButton item={item} variant="inline" />
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onToggleShortlist(item.id)}
                        aria-label={saved ? `Remove ${item.name} from shortlist` : `Add ${item.name} to shortlist`}
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-all cursor-pointer ${
                          saved
                            ? 'border-[#E06354] bg-[#E06354] text-white shadow-xs'
                            : 'border-[#E8DFD3] bg-[#FAF7F2] text-[#A2968A] hover:border-[#E06354] hover:text-[#E06354] dark:border-[#39322C] dark:bg-[#29231F] dark:text-[#8E8378] dark:hover:border-[#F07C6E] dark:hover:text-[#F07C6E]'
                        }`}
                      >
                        <Heart className={`h-4 w-4 ${saved ? 'fill-current' : ''}`} />
                      </button>
                    </div>

                    <p className="mt-2.5 text-xs leading-relaxed text-[#423B35] dark:text-[#DDD4CA]">
                      “{item.meaning}”
                    </p>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5 border-t border-[#F4EDE3] pt-2.5 dark:border-[#2F2925]">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#5E544B] dark:text-[#CFC5BA]">
                      <span
                        className="h-2 w-2 rounded-full dark:brightness-125"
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
                className="rounded-2xl border border-[#DFD5C7] bg-white px-6 py-2.5 text-xs font-semibold text-[#1F1C19] shadow-2xs transition-colors hover:bg-[#FAF7F2] dark:border-[#362F2A] dark:bg-[#211D1A] dark:text-[#F4EFE9] dark:hover:border-[#524840] dark:hover:bg-[#2B2521] cursor-pointer"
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
