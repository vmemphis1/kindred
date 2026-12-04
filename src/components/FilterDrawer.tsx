import { Globe2, RotateCcw, Sparkles, X } from 'lucide-react';
import { REGION_COUNTS } from '../data/names';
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
  matchingPoolCount: number;
  deckRemainingCount: number;
  passedCount: number;
  onClose: () => void;
  onUpdateFilters: (updater: Partial<FilterState>) => void;
  onResetFilters: () => void;
  onSetSurname: (surname: string) => void;
  onResetPassed: () => void;
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export function FilterDrawer({
  isOpen,
  filters,
  surname,
  matchingPoolCount,
  deckRemainingCount,
  passedCount,
  onClose,
  onUpdateFilters,
  onResetFilters,
  onSetSurname,
  onResetPassed,
}: FilterDrawerProps) {
  if (!isOpen) return null;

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
    <div className="fixed inset-0 z-50 flex justify-end bg-[#1F1C19]/40 backdrop-blur-[2px]">
      {/* Backdrop click to close */}
      <button
        type="button"
        aria-label="Close filters"
        onClick={onClose}
        className="flex-1 cursor-default"
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Filter baby names"
        className="flex h-full w-full max-w-md flex-col border-l border-[#E6DDD0] bg-[#FAF7F2] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#EAE2D6] px-5 py-4">
          <div>
            <h2 className="font-serif text-xl font-semibold text-[#1F1C19]">
              Filters & Preferences
            </h2>
            <p className="text-xs text-[#7D7267]">
              {deckRemainingCount.toLocaleString()} unseen · {matchingPoolCount.toLocaleString()} matching names
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close filter drawer"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E5DCD0] bg-white text-[#5B524A] hover:text-[#1F1C19] cursor-pointer"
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
              className="mb-2 block text-xs font-bold tracking-wider text-[#6E655D] uppercase"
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
              className="w-full rounded-xl border border-[#E3D9CB] bg-white px-3.5 py-2.5 text-sm text-[#1F1C19] placeholder:text-[#A99E93] focus:border-[#E06354] focus:outline-none focus:ring-2 focus:ring-[#E06354]/20"
            />
          </section>

          {/* Gender */}
          <section>
            <h3 className="mb-2 text-xs font-bold tracking-wider text-[#6E655D] uppercase">
              Gender
            </h3>
            <div className="grid grid-cols-4 gap-2">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'girl', label: 'Girl' },
                  { id: 'boy', label: 'Boy' },
                  { id: 'unisex', label: 'Unisex' },
                ] as { id: GenderFilter; label: string }[]
              ).map((g) => {
                const active = filters.gender === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onUpdateFilters({ gender: g.id })}
                    className={`rounded-xl border py-2 text-xs font-semibold transition-all cursor-pointer ${
                      active
                        ? 'border-[#1F1C19] bg-[#1F1C19] text-white'
                        : 'border-[#E3D9CB] bg-white text-[#4E463F] hover:border-[#C8B9A6]'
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
              <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-[#6E655D] uppercase">
                <Globe2 className="h-3.5 w-3.5" />
                Cultures & Regions
              </h3>
              {filters.regions.length > 0 && (
                <button
                  type="button"
                  onClick={() => onUpdateFilters({ regions: [] })}
                  className="text-xs font-semibold text-[#D95D4E] hover:underline cursor-pointer"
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
                    className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                      active
                        ? 'border-[#1F1C19] bg-[#1F1C19] text-[#FAF7F2]'
                        : 'border-[#E6DDD0] bg-white text-[#1F1C19] hover:border-[#CBBDAE]'
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: region.accent }}
                        />
                        <span className="text-xs font-semibold">{region.label}</span>
                      </div>
                      <p
                        className={`mt-0.5 truncate pl-4.5 text-[11px] ${
                          active ? 'text-[#CFC6BC]' : 'text-[#8C8177]'
                        }`}
                      >
                        {region.examples}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        active ? 'bg-white/15 text-white' : 'bg-[#F4EEE5] text-[#6A6056]'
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
              <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-[#6E655D] uppercase">
                <Sparkles className="h-3.5 w-3.5" />
                Meaning & Vibe
              </h3>
              {filters.vibes.length > 0 && (
                <button
                  type="button"
                  onClick={() => onUpdateFilters({ vibes: [] })}
                  className="text-xs font-semibold text-[#D95D4E] hover:underline cursor-pointer"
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
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                      active
                        ? 'border-[#E06354] bg-[#E06354] text-white'
                        : 'border-[#E4DACE] bg-white text-[#524941] hover:border-[#C9BBA8]'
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
            <h3 className="mb-2 text-xs font-bold tracking-wider text-[#6E655D] uppercase">
              Name Length
            </h3>
            <div className="grid grid-cols-4 gap-2">
              {(
                [
                  { id: 'all', label: 'Any' },
                  { id: 'short', label: 'Short (≤4)' },
                  { id: 'medium', label: 'Mid (5–7)' },
                  { id: 'long', label: 'Long (8+)' },
                ] as const
              ).map((opt) => {
                const active = filters.length === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateFilters({ length: opt.id })}
                    className={`rounded-xl border px-2 py-2 text-[11px] font-semibold transition-all cursor-pointer ${
                      active
                        ? 'border-[#1F1C19] bg-[#1F1C19] text-white'
                        : 'border-[#E3D9CB] bg-white text-[#4E463F] hover:border-[#C8B9A6]'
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
              <h3 className="text-xs font-bold tracking-wider text-[#6E655D] uppercase">
                Starts With
              </h3>
              {filters.letter && (
                <button
                  type="button"
                  onClick={() => onUpdateFilters({ letter: '' })}
                  className="text-xs font-semibold text-[#D95D4E] hover:underline cursor-pointer"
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
                    className={`rounded-lg border py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                      active
                        ? 'border-[#E06354] bg-[#E06354] text-white'
                        : 'border-[#E5DCD0] bg-white text-[#4E463F] hover:border-[#C9BBA8]'
                    }`}
                  >
                    {letter}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Re-swipe Passed Names */}
          {passedCount > 0 && (
            <section className="rounded-2xl border border-[#EAE2D6] bg-white p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#1F1C19]">
                    Bring back passed names
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#7D7267]">
                    Return {passedCount.toLocaleString()} passed names to your deck. Your shortlist stays untouched.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onResetPassed}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#E2D8C9] bg-[#FAF7F2] px-3 py-2 text-xs font-semibold text-[#1F1C19] hover:bg-[#F0E8DC] cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>
              </div>
            </section>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center gap-3 border-t border-[#EAE2D6] bg-[#FAF7F2] px-5 py-4">
          <button
            type="button"
            onClick={onResetFilters}
            className="rounded-xl border border-[#DFD5C7] bg-white px-4 py-2.5 text-xs font-semibold text-[#5C534B] hover:text-[#1F1C19] cursor-pointer"
          >
            Reset Filters
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl bg-[#1F1C19] py-2.5 text-sm font-semibold text-[#FAF7F2] shadow-sm hover:bg-[#322D28] cursor-pointer"
          >
            Show {deckRemainingCount.toLocaleString()} Names
          </button>
        </div>
      </aside>
    </div>
  );
}
