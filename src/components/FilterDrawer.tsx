import { useEffect } from 'react';
import { Globe2, Sparkles, X } from 'lucide-react';
import { REGION_COUNTS } from '../data/names';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import { useSlidingIndicator } from '../hooks/useSlidingIndicator';
import {
  ALL_VIBES,
  REGIONS,
  type CulturalRegion,
  type FilterState,
  type GenderFilter,
  type NameVibe,
} from '../types';

interface FilterDrawerProps {
  isOpen: boolean;
  filters: FilterState;
  surname: string;
  deckRemainingCount: number;
  onClose: () => void;
  onUpdateFilters: (updater: Partial<FilterState>) => void;
  onResetFilters: () => void;
  onSetSurname: (surname: string) => void;
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

const GENDER_OPTIONS: { id: GenderFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'girl', label: 'Girl' },
  { id: 'boy', label: 'Boy' },
  { id: 'unisex', label: 'Unisex' },
];

const GENDER_PILL_TONE: Record<GenderFilter, string> = {
  all: 'bg-[#1F1C19] dark:bg-[#F2EAE0]',
  girl: 'bg-[#C95D63]',
  boy: 'bg-[#3B6E8C]',
  unisex: 'bg-[#4A7C59]',
};

const LENGTH_OPTIONS = [
  { id: 'all', label: 'Any' },
  { id: 'short', label: 'Short (≤4)' },
  { id: 'medium', label: 'Mid (5–7)' },
  { id: 'long', label: 'Long (8+)' },
] as const;

export function FilterDrawer({
  isOpen,
  filters,
  surname,
  deckRemainingCount,
  onClose,
  onUpdateFilters,
  onResetFilters,
  onSetSurname,
}: FilterDrawerProps) {
  const { mounted, visible } = useAnimatedPresence(isOpen, 280);
  const genderSlider = useSlidingIndicator<HTMLDivElement>(filters.gender, [mounted]);
  const lengthSlider = useSlidingIndicator<HTMLDivElement>(filters.length, [mounted]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!mounted) return null;

  const toggleRegion = (region: CulturalRegion) => {
    const exists = filters.regions.includes(region);
    onUpdateFilters({
      regions: exists
        ? filters.regions.filter((r) => r !== region)
        : [...filters.regions, region],
    });
  };

  const toggleVibe = (vibe: NameVibe) => {
    const exists = filters.vibes.includes(vibe);
    onUpdateFilters({
      vibes: exists ? filters.vibes.filter((v) => v !== vibe) : [...filters.vibes, vibe],
    });
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex justify-end transition-opacity duration-280 ease-out ${
        visible ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
    >
      {/* Backdrop click to close */}
      <button
        type="button"
        aria-label="Close filters"
        onClick={onClose}
        className="fixed inset-0 bg-[#1F1C19]/40 backdrop-blur-[2px] cursor-default dark:bg-black/65"
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Filter baby names"
        className={`relative z-10 flex h-full w-full max-w-md flex-col border-l border-[#E6DDD0] bg-[#FAF7F2] shadow-2xl transition-transform dark:border-[#352E29] dark:bg-[#1A1614] ${
          visible
            ? 'translate-x-0 duration-380 ease-[cubic-bezier(0.22,1,0.36,1)]'
            : 'translate-x-full duration-250 ease-in'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#EAE2D6] px-5 py-4 dark:border-[#2E2823]">
          <div>
            <h2 className="font-serif text-xl font-semibold text-[#1F1C19] dark:text-[#F4EFE9]">
              Filters & Preferences
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close filter drawer"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E5DCD0] bg-white text-[#5B524A] transition-all duration-200 hover:text-[#1F1C19] active:scale-90 dark:border-[#362F2A] dark:bg-[#241F1C] dark:text-[#A99E93] dark:hover:border-[#524840] dark:hover:text-[#F4EFE9] cursor-pointer"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {/* Last Name Preview */}
          <section>
            <label
              htmlFor="filter-surname"
              className="mb-2 block text-xs font-bold tracking-wider text-[#6E655D] uppercase dark:text-[#A99E93]"
            >
              Last Name Preview
            </label>
            <input
              id="filter-surname"
              type="text"
              value={surname}
              onChange={(e) => onSetSurname(e.target.value)}
              placeholder="Add your family surname (optional)"
              maxLength={32}
              className="w-full rounded-xl border border-[#E3D9CB] bg-white px-3.5 py-2.5 text-sm text-[#1F1C19] placeholder:text-[#A99E93] transition-colors focus:border-[#E06354] focus:outline-none focus:ring-2 focus:ring-[#E06354]/20 dark:border-[#362F2A] dark:bg-[#241F1C] dark:text-[#F4EFE9] dark:placeholder:text-[#8E8378] dark:focus:border-[#F07C6E] dark:focus:ring-[#F07C6E]/25"
            />
          </section>

          {/* Gender */}
          <section>
            <h3 className="mb-2 text-xs font-bold tracking-wider text-[#6E655D] uppercase dark:text-[#A99E93]">
              Gender
            </h3>
            <div
              ref={genderSlider.containerRef}
              role="group"
              aria-label="Filter by gender"
              className="relative grid grid-cols-4 overflow-hidden rounded-xl border border-[#E3D9CB] bg-white p-1 dark:border-[#362F2A] dark:bg-[#241F1C]"
            >
              <span
                aria-hidden="true"
                style={genderSlider.indicatorStyle}
                className={`pointer-events-none absolute top-0 left-0 z-0 rounded-lg shadow-xs ${
                  genderSlider.animated ? 'sliding-pill' : ''
                } ${GENDER_PILL_TONE[filters.gender]}`}
              />
              {GENDER_OPTIONS.map((g) => {
                const active = filters.gender === g.id;
                return (
                  <button
                    key={g.id}
                    ref={genderSlider.setItemRef(g.id)}
                    type="button"
                    onClick={() => onUpdateFilters({ gender: g.id })}
                    className={`relative z-10 rounded-lg py-1.5 text-xs font-semibold transition-colors duration-300 active:scale-[0.96] cursor-pointer ${
                      active
                        ? g.id === 'all'
                          ? 'text-white dark:text-[#1A1614]'
                          : 'text-white'
                        : 'text-[#4E463F] hover:text-[#1F1C19] dark:text-[#DDD4CA] dark:hover:text-[#F4EFE9]'
                    }`}
                  >
                    {g.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Cultural Regions */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-[#6E655D] uppercase dark:text-[#A99E93]">
                <Globe2 className="h-3.5 w-3.5" />
                Cultures & Regions
              </h3>
              {filters.regions.length > 0 && (
                <button
                  type="button"
                  onClick={() => onUpdateFilters({ regions: [] })}
                  className="animate-pop-in text-xs font-semibold text-[#D95D4E] hover:underline dark:text-[#F07C6E] cursor-pointer"
                >
                  All cultures
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 gap-2">
              {REGIONS.map((region) => {
                const active = filters.regions.includes(region.id);
                const count = REGION_COUNTS[region.id] ?? 0;
                return (
                  <button
                    key={region.id}
                    type="button"
                    onClick={() => toggleRegion(region.id)}
                    className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-all duration-200 active:scale-[0.985] cursor-pointer ${
                      active
                        ? 'border-[#1F1C19] bg-[#1F1C19] text-[#FAF7F2] shadow-xs dark:border-[#F2EAE0] dark:bg-[#F2EAE0] dark:text-[#1A1614]'
                        : 'border-[#E6DDD0] bg-white text-[#1F1C19] hover:border-[#CBBDAE] dark:border-[#362F2A] dark:bg-[#241F1C] dark:text-[#F4EFE9] dark:hover:border-[#524840]'
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2.5 w-2.5 shrink-0 rounded-full transition-transform duration-200 ${active ? 'scale-110' : 'dark:brightness-125'}`}
                          style={{ backgroundColor: region.accent }}
                        />
                        <span className="text-xs font-semibold">{region.label}</span>
                      </div>
                      <p
                        className={`mt-0.5 truncate pl-4.5 text-[11px] transition-colors duration-200 ${
                          active
                            ? 'text-[#CFC6BC] dark:text-[#574E46]'
                            : 'text-[#8C8177] dark:text-[#9D9185]'
                        }`}
                      >
                        {region.examples}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold transition-colors duration-200 ${
                        active
                          ? 'bg-white/15 text-white dark:bg-[#1A1614]/12 dark:text-[#1A1614]'
                          : 'bg-[#F4EEE5] text-[#6A6056] dark:bg-[#312A25] dark:text-[#CFC5BA]'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Meaning & Vibe Themes */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-[#6E655D] uppercase dark:text-[#A99E93]">
                <Sparkles className="h-3.5 w-3.5" />
                Meaning & Vibe
              </h3>
              {filters.vibes.length > 0 && (
                <button
                  type="button"
                  onClick={() => onUpdateFilters({ vibes: [] })}
                  className="animate-pop-in text-xs font-semibold text-[#D95D4E] hover:underline dark:text-[#F07C6E] cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {ALL_VIBES.map((vibe) => {
                const active = filters.vibes.includes(vibe);
                return (
                  <button
                    key={vibe}
                    type="button"
                    onClick={() => toggleVibe(vibe)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-all duration-200 active:scale-95 cursor-pointer ${
                      active
                        ? 'border-[#E06354] bg-[#E06354] text-white shadow-xs shadow-[#E06354]/20'
                        : 'border-[#E4DACE] bg-white text-[#524941] hover:border-[#C9BBA8] dark:border-[#362F2A] dark:bg-[#241F1C] dark:text-[#DDD4CA] dark:hover:border-[#524840]'
                    }`}
                  >
                    {vibe}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Name Length */}
          <section>
            <h3 className="mb-2 text-xs font-bold tracking-wider text-[#6E655D] uppercase dark:text-[#A99E93]">
              Name Length
            </h3>
            <div
              ref={lengthSlider.containerRef}
              role="group"
              aria-label="Filter by name length"
              className="relative grid grid-cols-4 overflow-hidden rounded-xl border border-[#E3D9CB] bg-white p-1 dark:border-[#362F2A] dark:bg-[#241F1C]"
            >
              <span
                aria-hidden="true"
                style={lengthSlider.indicatorStyle}
                className={`pointer-events-none absolute top-0 left-0 z-0 rounded-lg bg-[#1F1C19] shadow-xs dark:bg-[#F2EAE0] ${
                  lengthSlider.animated ? 'sliding-pill' : ''
                }`}
              />
              {LENGTH_OPTIONS.map((opt) => {
                const active = filters.length === opt.id;
                return (
                  <button
                    key={opt.id}
                    ref={lengthSlider.setItemRef(opt.id)}
                    type="button"
                    onClick={() => onUpdateFilters({ length: opt.id })}
                    className={`relative z-10 whitespace-nowrap rounded-lg px-1 py-1.5 text-[11px] font-semibold transition-colors duration-300 active:scale-[0.96] sm:px-1.5 cursor-pointer ${
                      active
                        ? 'text-white dark:text-[#1A1614]'
                        : 'text-[#4E463F] hover:text-[#1F1C19] dark:text-[#DDD4CA] dark:hover:text-[#F4EFE9]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Starting Letter */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-bold tracking-wider text-[#6E655D] uppercase dark:text-[#A99E93]">
                Starts With
              </h3>
              {filters.letter && (
                <button
                  type="button"
                  onClick={() => onUpdateFilters({ letter: '' })}
                  className="animate-pop-in text-xs font-semibold text-[#D95D4E] hover:underline dark:text-[#F07C6E] cursor-pointer"
                >
                  Any letter
                </button>
              )}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {ALPHABET.map((letter) => {
                const active = filters.letter === letter;
                return (
                  <button
                    key={letter}
                    type="button"
                    onClick={() => onUpdateFilters({ letter: active ? '' : letter })}
                    className={`rounded-lg border py-1.5 text-xs font-semibold transition-all duration-200 active:scale-90 cursor-pointer ${
                      active
                        ? 'border-[#E06354] bg-[#E06354] text-white shadow-xs shadow-[#E06354]/20'
                        : 'border-[#E5DCD0] bg-white text-[#4E463F] hover:border-[#C9BBA8] dark:border-[#362F2A] dark:bg-[#241F1C] dark:text-[#DDD4CA] dark:hover:border-[#524840]'
                    }`}
                  >
                    {letter}
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="flex items-center gap-3 border-t border-[#EAE2D6] bg-[#FAF7F2] px-5 py-4 dark:border-[#2E2823] dark:bg-[#1A1614]">
          <button
            type="button"
            onClick={onResetFilters}
            className="rounded-xl border border-[#DFD5C7] bg-white px-4 py-2.5 text-xs font-semibold text-[#5C534B] transition-all duration-200 hover:text-[#1F1C19] active:scale-95 dark:border-[#362F2A] dark:bg-[#241F1C] dark:text-[#CFC5BA] dark:hover:border-[#524840] dark:hover:text-[#F4EFE9] cursor-pointer"
          >
            Reset Filters
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl bg-[#1F1C19] py-2.5 text-sm font-semibold text-[#FAF7F2] shadow-sm transition-all duration-200 hover:bg-[#322D28] active:scale-[0.98] dark:bg-[#F2EAE0] dark:text-[#1A1614] dark:hover:bg-[#E4DACD] cursor-pointer"
          >
            Show {deckRemainingCount.toLocaleString()} Names
          </button>
        </div>
      </aside>
    </div>
  );
}
