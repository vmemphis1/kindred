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
      className={`fixed inset-0 z-50 flex justify-end transition-opacity duration-240 ease-out ${
        visible ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
    >
      {/* Backdrop click to close — flat dim without backdrop-blur */}
      <button
        type="button"
        aria-label="Close filters"
        onClick={onClose}
        className="fixed inset-0 bg-black/35 cursor-default dark:bg-black/65"
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Filter baby names"
        className={`relative z-10 flex h-full w-full max-w-md flex-col border-l border-line bg-canvas shadow-2xl transition-transform ${
          visible
            ? 'translate-x-0 duration-320 ease-[cubic-bezier(0.22,1,0.36,1)]'
            : 'translate-x-full duration-220 ease-in'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="font-serif text-[22px] font-normal tracking-[-0.015em] text-ink">
            Filters
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close filter drawer"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface text-ink-secondary transition-colors duration-150 hover:border-line-strong hover:text-ink cursor-pointer"
          >
            <X className="h-4 w-4" strokeWidth={1.85} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {/* Last Name Preview */}
          <section>
            <label
              htmlFor="filter-surname"
              className="mb-2 block text-[11px] font-semibold tracking-[0.08em] text-ink-muted uppercase"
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
              className="w-full rounded-full border border-line bg-surface px-4 py-2.5 text-sm text-ink placeholder:text-ink-muted transition-colors focus:border-sage focus:outline-none focus:ring-2 focus:ring-sage/15"
            />
          </section>

          {/* Cultural Regions */}
          <section>
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.08em] text-ink-muted uppercase">
                <Globe2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                Cultures & Regions
              </h3>
              {filters.regions.length > 0 && (
                <button
                  type="button"
                  onClick={() => onUpdateFilters({ regions: [] })}
                  className="animate-pop-in text-xs font-medium text-sage hover:underline cursor-pointer"
                >
                  All cultures
                </button>
              )}
            </div>
            <div role="group" aria-label="Filter by cultures and regions" className="grid grid-cols-1 gap-1.5">
              {REGIONS.map((region) => {
                const active = filters.regions.includes(region.id);
                const count = (regionCounts ?? REGION_COUNTS)[region.id] ?? 0;
                return (
                  <button
                    key={region.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleRegion(region.id)}
                    className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-colors duration-150 cursor-pointer ${
                      active
                        ? 'border-sage-fill bg-sage-fill text-on-accent'
                        : 'border-line bg-surface text-ink hover:border-line-strong'
                    }`}
                  >
                    <span className="min-w-0 truncate pr-2 text-xs font-medium">{region.label}</span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums ${
                        active
                          ? 'bg-white/18 text-on-accent'
                          : 'bg-subtle text-ink-secondary'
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
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="text-[11px] font-semibold tracking-[0.08em] text-ink-muted uppercase">
                Starts With
              </h3>
              {filters.letters.length > 0 && (
                <button
                  type="button"
                  onClick={() => onUpdateFilters({ letters: [] })}
                  className="animate-pop-in text-xs font-medium text-sage hover:underline cursor-pointer"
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
                    className={`rounded-lg border py-1.5 text-xs font-medium transition-colors duration-150 cursor-pointer ${
                      active
                        ? 'border-sage-fill bg-sage-fill text-on-accent'
                        : 'border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink'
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
        <div className="flex items-center gap-2.5 border-t border-line bg-canvas px-5 py-4">
          <button
            type="button"
            onClick={onResetFilters}
            className="rounded-full border border-line bg-surface px-4 py-2.5 text-xs font-medium text-ink-secondary transition-colors duration-150 hover:border-line-strong hover:text-ink cursor-pointer"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-full bg-sage-fill py-2.5 text-sm font-medium text-on-accent transition-[background-color,transform] duration-150 hover:bg-sage-hover active:scale-[0.98] cursor-pointer tabular-nums"
          >
            Show {matchingCount.toLocaleString()} {matchingCount === 1 ? 'Name' : 'Names'}
          </button>
        </div>
      </aside>
    </div>
  );
}
