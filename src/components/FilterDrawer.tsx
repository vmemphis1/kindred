import { useEffect } from 'react';
import { Globe2, X } from 'lucide-react';
import { REGION_COUNTS } from '../data/names';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import { REGIONS, type CulturalRegion, type FilterState } from '../types';

interface FilterDrawerProps {
  isOpen: boolean;
  filters: FilterState;
  surname: string;
  matchingCount: number;
  regionCounts?: Partial<Record<CulturalRegion, number>>;
  onClose: () => void;
  onUpdateFilters: (updater: Partial<FilterState>) => void;
  onResetFilters: () => void;
  onSetSurname: (surname: string) => void;
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export function FilterDrawer({
  isOpen,
  filters,
  surname,
  matchingCount,
  regionCounts,
  onClose,
  onUpdateFilters,
  onResetFilters,
  onSetSurname,
}: FilterDrawerProps) {
  const { mounted, visible } = useAnimatedPresence(isOpen, 280);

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

  const toggleLetter = (letter: string) => {
    const exists = filters.letters.includes(letter);
    onUpdateFilters({
      letters: exists
        ? filters.letters.filter((l) => l !== letter)
        : [...filters.letters, letter].sort(),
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
        className={`relative z-10 flex h-full w-full max-w-md flex-col border-l border-[#E6DDD0] bg-[#FAF7F2] shadow-2xl transition-transform dark:border-[#2E2E2E] dark:bg-[#181818] ${
          visible
            ? 'translate-x-0 duration-380 ease-[cubic-bezier(0.22,1,0.36,1)]'
            : 'translate-x-full duration-250 ease-in'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#EAE2D6] px-5 py-4 dark:border-[#292929]">
          <div>
            <h2 className="font-serif text-xl font-semibold text-[#1F1C19] dark:text-[#F4EFE9]">
              Filters & Preferences
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close filter drawer"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E5DCD0] bg-white text-[#5B524A] transition-all duration-200 hover:text-[#1F1C19] active:scale-90 dark:border-[#303030] dark:bg-[#222222] dark:text-[#A99E93] dark:hover:border-[#4A4A4A] dark:hover:text-[#F4EFE9] cursor-pointer"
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
              className="w-full rounded-xl border border-[#E3D9CB] bg-white px-3.5 py-2.5 text-sm text-[#1F1C19] placeholder:text-[#A99E93] transition-colors focus:border-[#E06354] focus:outline-none focus:ring-2 focus:ring-[#E06354]/20 dark:border-[#303030] dark:bg-[#222222] dark:text-[#F4EFE9] dark:placeholder:text-[#8E8378] dark:focus:border-[#F07C6E] dark:focus:ring-[#F07C6E]/25"
            />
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
            <div role="group" aria-label="Filter by cultures and regions" className="grid grid-cols-1 gap-2">
              {REGIONS.map((region) => {
                const active = filters.regions.includes(region.id);
                const count = (regionCounts ?? REGION_COUNTS)[region.id] ?? 0;
                return (
                  <button
                    key={region.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleRegion(region.id)}
                    className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-all duration-200 active:scale-[0.985] cursor-pointer ${
                      active
                        ? 'border-[#1F1C19] bg-[#1F1C19] text-[#FAF7F2] shadow-xs dark:border-[#F2EAE0] dark:bg-[#F2EAE0] dark:text-[#181818]'
                        : 'border-[#E6DDD0] bg-white text-[#1F1C19] hover:border-[#CBBDAE] dark:border-[#303030] dark:bg-[#222222] dark:text-[#F4EFE9] dark:hover:border-[#4A4A4A]'
                    }`}
                  >
                    <span className="min-w-0 truncate pr-2 text-xs font-semibold">{region.label}</span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold transition-colors duration-200 ${
                        active
                          ? 'bg-white/15 text-white dark:bg-[#181818]/12 dark:text-[#181818]'
                          : 'bg-[#F4EEE5] text-[#6A6056] dark:bg-[#2E2E2E] dark:text-[#CFC5BA]'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Starting Letters */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-bold tracking-wider text-[#6E655D] uppercase dark:text-[#A99E93]">
                Starts With
              </h3>
              {filters.letters.length > 0 && (
                <button
                  type="button"
                  onClick={() => onUpdateFilters({ letters: [] })}
                  className="animate-pop-in text-xs font-semibold text-[#D95D4E] hover:underline dark:text-[#F07C6E] cursor-pointer"
                >
                  Any letter
                </button>
              )}
            </div>
            <div
              role="group"
              aria-label="Filter by starting letters"
              className="grid grid-cols-7 gap-1.5"
            >
              {ALPHABET.map((letter) => {
                const active = filters.letters.includes(letter);
                return (
                  <button
                    key={letter}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleLetter(letter)}
                    className={`rounded-lg border py-1.5 text-xs font-semibold transition-all duration-200 active:scale-90 cursor-pointer ${
                      active
                        ? 'border-[#E06354] bg-[#E06354] text-white shadow-xs shadow-[#E06354]/20'
                        : 'border-[#E5DCD0] bg-white text-[#4E463F] hover:border-[#C9BBA8] dark:border-[#303030] dark:bg-[#222222] dark:text-[#DDD4CA] dark:hover:border-[#4A4A4A]'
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
        <div className="flex items-center gap-3 border-t border-[#EAE2D6] bg-[#FAF7F2] px-5 py-4 dark:border-[#292929] dark:bg-[#181818]">
          <button
            type="button"
            onClick={onResetFilters}
            className="rounded-xl border border-[#DFD5C7] bg-white px-4 py-2.5 text-xs font-semibold text-[#5C534B] transition-all duration-200 hover:text-[#1F1C19] active:scale-95 dark:border-[#303030] dark:bg-[#222222] dark:text-[#CFC5BA] dark:hover:border-[#4A4A4A] dark:hover:text-[#F4EFE9] cursor-pointer"
          >
            Reset Filters
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl bg-[#1F1C19] py-2.5 text-sm font-semibold text-[#FAF7F2] shadow-sm transition-all duration-200 hover:bg-[#322D28] active:scale-[0.98] dark:bg-[#F2EAE0] dark:text-[#181818] dark:hover:bg-[#E4DACD] cursor-pointer"
          >
            Show {matchingCount.toLocaleString()} {matchingCount === 1 ? 'Name' : 'Names'}
          </button>
        </div>
      </aside>
    </div>
  );
}
