import { useEffect, useState } from 'react';
import { Heart, Search, X } from 'lucide-react';
import { useSlidingIndicator } from '../hooks/useSlidingIndicator';
import type { BabyName, GenderFilter, ShortlistEntry } from '../types';
import { PronounceButton } from './PronounceButton';

interface ExploreViewProps {
  matches: BabyName[];
  query: string;
  gender: GenderFilter;
  hasExtraFilters: boolean;
  shortlist: Record<string, ShortlistEntry>;
  surname: string;
  onQueryChange: (query: string) => void;
  onGenderChange: (gender: GenderFilter) => void;
  onResetFilters: () => void;
  onToggleShortlist: (id: string) => void;
}

const GENDER_OPTIONS: { id: GenderFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'girl', label: 'Girl' },
  { id: 'boy', label: 'Boy' },
  { id: 'unisex', label: 'Unisex' },
];

const GENDER_LABEL: Record<BabyName['gender'], string> = {
  girl: 'Girl',
  boy: 'Boy',
  unisex: 'Unisex',
};

export function ExploreView({
  matches,
  query,
  gender,
  hasExtraFilters,
  shortlist,
  surname,
  onQueryChange,
  onGenderChange,
  onResetFilters,
  onToggleShortlist,
}: ExploreViewProps) {
  const [visibleCount, setVisibleCount] = useState(60);
  const [poppedHeartId, setPoppedHeartId] = useState<string | null>(null);
  const genderSlider = useSlidingIndicator<HTMLDivElement>(gender);

  useEffect(() => {
    setVisibleCount(60);
  }, [matches]);

  const cleanSurname = surname.trim();
  const displayed = matches.slice(0, visibleCount);

  const handleToggleHeart = (id: string) => {
    onToggleShortlist(id);
    setPoppedHeartId(null);
    window.requestAnimationFrame(() => setPoppedHeartId(id));
  };

  return (
    <div className="mx-auto w-full max-w-3xl flex-1 px-4 pt-6 pb-24 sm:px-6 sm:pt-8 sm:pb-14">
      <h1 className="font-serif text-[28px] sm:text-[34px] font-normal tracking-[-0.02em] text-ink">
        Explore
      </h1>

      {/* Search + Gender Control */}
      <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-ink-muted"
            strokeWidth={1.8}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.currentTarget.blur();
              }
            }}
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            aria-label="Search names"
            placeholder="Search by name, origin, or meaning"
            className={`w-full rounded-full border border-line bg-surface py-2.5 pl-10 text-sm text-ink placeholder:text-ink-muted transition-colors focus:border-sage focus:outline-none focus:ring-2 focus:ring-sage/15 ${
              query ? 'pr-10' : 'pr-4'
            }`}
          />
          {query && (
            <button
              type="button"
              onClick={() => onQueryChange('')}
              aria-label="Clear search"
              className="animate-pop-in absolute top-1/2 right-3.5 -translate-y-1/2 text-ink-muted transition-colors hover:text-ink cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div
          ref={genderSlider.containerRef}
          role="group"
          aria-label="Filter by gender"
          className="relative grid w-full grid-cols-4 overflow-hidden rounded-full bg-subtle p-1 sm:flex sm:w-auto sm:flex-none"
        >
          <span
            aria-hidden="true"
            style={genderSlider.indicatorStyle}
            className={`pointer-events-none absolute top-0 left-0 z-0 rounded-full bg-surface shadow-xs ${
              genderSlider.animated ? 'sliding-pill' : ''
            }`}
          />
          {GENDER_OPTIONS.map((opt) => {
            const active = gender === opt.id;
            return (
              <button
                key={opt.id}
                ref={genderSlider.setItemRef(opt.id)}
                type="button"
                aria-pressed={active}
                onClick={() => onGenderChange(opt.id)}
                className={`relative z-10 whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs transition-colors duration-200 sm:px-3.5 cursor-pointer ${
                  active ? 'font-semibold text-ink' : 'font-medium text-ink-secondary hover:text-ink'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results Grid */}
      {displayed.length === 0 ? (
        <div className="animate-pop-in mt-8 rounded-2xl border border-line bg-surface p-10 text-center">
          <p className="font-serif text-lg font-normal text-ink">
            {query.trim() ? `No names found for “${query.trim()}”` : 'No names match your filters'}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            Try a different search keyword, gender, or filter selection.
          </p>
          {(hasExtraFilters || query.trim() || gender !== 'all') && (
            <button
              type="button"
              onClick={() => {
                onQueryChange('');
                onGenderChange('all');
                if (hasExtraFilters) onResetFilters();
              }}
              className="mt-4 rounded-full border border-line bg-canvas px-4 py-2 text-xs font-medium text-ink transition-colors hover:border-line-strong cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {displayed.map((item) => {
              const saved = Boolean(shortlist[item.id]);

              return (
                <article
                  key={item.id}
                  className="list-row-perf flex flex-col justify-between rounded-2xl border border-line bg-surface px-5 py-4 transition-colors duration-150 hover:border-line-strong"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="font-serif text-[21px] font-normal leading-tight tracking-[-0.015em] text-ink">
                          {item.name}
                          {cleanSurname && (
                            <span className="ml-1.5 text-[16px] text-ink-muted">
                              {cleanSurname}
                            </span>
                          )}
                        </h3>
                        <div className="mt-0.5">
                          <PronounceButton item={item} variant="inline" />
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleToggleHeart(item.id)}
                        aria-label={saved ? `Remove ${item.name} from shortlist` : `Add ${item.name} to shortlist`}
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors duration-150 active:scale-92 cursor-pointer ${
                          saved
                            ? 'bg-sage-fill text-on-accent'
                            : 'border border-line bg-canvas text-ink-muted hover:border-sage/40 hover:text-sage'
                        }`}
                      >
                        <Heart
                          onAnimationEnd={() => setPoppedHeartId((cur) => (cur === item.id ? null : cur))}
                          className={`h-4 w-4 ${saved ? 'fill-current' : ''} ${
                            poppedHeartId === item.id ? 'animate-heart-pop' : ''
                          }`}
                          strokeWidth={1.8}
                        />
                      </button>
                    </div>

                    <p className="mt-2 text-[13px] leading-relaxed text-ink-secondary">
                      “{item.meaning}”
                    </p>
                  </div>

                  <p className="mt-2.5 text-[11px] text-ink-muted">
                    {item.origin} · {GENDER_LABEL[item.gender]}
                  </p>
                </article>
              );
            })}
          </div>

          {visibleCount < matches.length && (
            <div className="mt-7 text-center">
              <button
                type="button"
                onClick={() => setVisibleCount((n) => n + 60)}
                className="rounded-full border border-line bg-surface px-6 py-2.5 text-xs font-medium text-ink transition-colors duration-150 hover:border-line-strong hover:bg-subtle cursor-pointer tabular-nums"
              >
                Show more ({(matches.length - visibleCount).toLocaleString()} remaining)
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
