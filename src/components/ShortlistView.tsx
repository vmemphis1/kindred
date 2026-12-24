import { useMemo, useState } from 'react';
import {
  Check,
  Compass,
  Copy,
  Download,
  Sparkles,
  Star,
  Trash2,
  Users,
} from 'lucide-react';
import { useSlidingIndicator } from '../hooks/useSlidingIndicator';
import type { BabyName, ShortlistEntry } from '../types';
import { buildShortlistCsv, formatShortlistText } from '../utils/share';
import { BrandMark } from './BrandMark';
import { PartnerMatchPanel, type PartnerMatchPanelProps } from './PartnerMatchPanel';
import { PronounceButton } from './PronounceButton';

export interface ShortlistRow {
  entry: ShortlistEntry;
  item: BabyName;
}

export type ShortlistTab = 'all' | 'top' | 'matches' | 'girl' | 'boy' | 'unisex';

interface ShortlistViewProps {
  allItems: ShortlistRow[];
  filteredItems: ShortlistRow[];
  tab: ShortlistTab;
  hasExtraFilters: boolean;
  surname: string;
  mutualMatchIds: string[];
  /** Whether there is a partner to compare with, even if nothing matches yet. */
  hasPartner: boolean;
  partner: Omit<PartnerMatchPanelProps, 'shortlistIds' | 'matchCount'>;
  onTabChange: (tab: ShortlistTab) => void;
  onResetFilters: () => void;
  onToggleSuperLike: (id: string) => void;
  onRemove: (id: string) => void;
  onGoToDiscover: () => void;
  onNotify: (msg: string) => void;
}

const GENDER_LABEL: Record<BabyName['gender'], string> = {
  girl: 'Girl',
  boy: 'Boy',
  unisex: 'Unisex',
};

export function ShortlistView({
  allItems,
  filteredItems,
  tab,
  hasExtraFilters,
  surname,
  mutualMatchIds,
  hasPartner,
  partner,
  onTabChange,
  onResetFilters,
  onToggleSuperLike,
  onRemove,
  onGoToDiscover,
  onNotify,
}: ShortlistViewProps) {
  const [showPartnerPanel, setShowPartnerPanel] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [poppedStarId, setPoppedStarId] = useState<string | null>(null);

  const cleanSurname = surname.trim();
  const mutualMatchSet = useMemo(() => new Set(mutualMatchIds), [mutualMatchIds]);

  const tabSlider = useSlidingIndicator<HTMLDivElement>(tab, [hasPartner]);

  const handleToggleStar = (id: string) => {
    onToggleSuperLike(id);
    setPoppedStarId(null);
    window.requestAnimationFrame(() => setPoppedStarId(id));
  };

  const copyWithFeedback = async (key: string, text: string, message: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onNotify(message);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      onNotify('Could not access clipboard — please copy manually');
    }
  };

  const handleExportCsv = () => {
    const csv = buildShortlistCsv(allItems, surname);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kindred-baby-name-shortlist.csv';
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Downloaded shortlist as CSV');
  };

  const partnerPanel = (
    <PartnerMatchPanel
      {...partner}
      shortlistIds={allItems.map(({ item }) => item.id)}
      matchCount={mutualMatchIds.length}
      isOpen={showPartnerPanel}
      copiedKey={copiedKey}
      onCopy={copyWithFeedback}
      onClose={() => setShowPartnerPanel(false)}
    />
  );

  if (allItems.length === 0 && !partner.partnerList && !partner.session) {
    return (
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-5 py-16 pb-28 text-center">
        <BrandMark className="h-9 w-9 text-rose" />
        <h1 className="mt-4 font-serif text-[28px] sm:text-[32px] font-normal tracking-[-0.02em] text-ink">
          Your shortlist is waiting
        </h1>
        <p className="mt-2 text-sm text-ink-secondary">
          Swipe right on names you love, or find names together with your partner.
        </p>
        <div className="mt-7 flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={onGoToDiscover}
            className="inline-flex items-center gap-2 rounded-full bg-sage-fill px-6 py-3 text-sm font-medium text-on-accent transition-[background-color,transform] duration-150 hover:bg-sage-hover active:scale-[0.98] cursor-pointer"
          >
            <Compass className="h-4 w-4" strokeWidth={1.8} />
            Start Discovering
          </button>
          <button
            type="button"
            onClick={() => setShowPartnerPanel((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:text-ink cursor-pointer"
          >
            <Users className="h-3.5 w-3.5" strokeWidth={1.8} />
            Partner Match
          </button>
        </div>

        {partnerPanel}
      </div>
    );
  }

  const subtitle = hasPartner
    ? `${mutualMatchIds.length} mutual ${mutualMatchIds.length === 1 ? 'match' : 'matches'} · ${allItems.length} saved`
    : `${allItems.length} saved ${allItems.length === 1 ? 'name' : 'names'}`;

  let emptyMessage = {
    title: 'No shortlisted names match this view',
    hint: 'Try switching to another tab.',
  };
  if (allItems.length === 0) {
    emptyMessage = {
      title: 'No names yet',
      hint: 'Swipe right on names you love, and they will show up here.',
    };
  } else if (hasExtraFilters) {
    emptyMessage = {
      title: 'No shortlisted names match your filters',
      hint: 'Try switching tabs or resetting your active filters.',
    };
  } else if (tab === 'matches') {
    emptyMessage = {
      title: 'No matches yet',
      hint: 'A name shows up here once you’ve both shortlisted it.',
    };
  }

  return (
    <div className="mx-auto w-full max-w-2xl flex-1 px-4 pt-6 pb-24 sm:px-6 sm:pt-8 sm:pb-14">
      {/* Centered Editorial Header */}
      <div className="text-center">
        <BrandMark className="mx-auto h-6 w-6 text-rose" />
        <h1 className="mt-2.5 font-serif text-[28px] sm:text-[34px] font-normal tracking-[-0.02em] text-ink">
          Your Shortlist
        </h1>
        <p className="mt-1 text-xs sm:text-[13px] text-ink-secondary tabular-nums">
          {subtitle}
        </p>

        {/* Quiet Utility Actions */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setShowPartnerPanel((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-[border-color,background-color,color] duration-150 cursor-pointer ${
              showPartnerPanel || partner.partnerList || partner.session
                ? 'border-sage/35 bg-sage-soft text-sage'
                : 'border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink'
            }`}
          >
            <Users className="h-3.5 w-3.5" strokeWidth={1.8} />
            Partner Match
          </button>

          {allItems.length > 0 && (
            <>
              <button
                type="button"
                onClick={() =>
                  copyWithFeedback(
                    'text',
                    formatShortlistText(allItems, surname),
                    'Shortlist copied with meanings!',
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 py-1.5 text-xs font-medium text-ink-secondary transition-[border-color,color] duration-150 hover:border-line-strong hover:text-ink cursor-pointer"
              >
                {copiedKey === 'text' ? (
                  <Check className="animate-badge-pop h-3.5 w-3.5 text-sage" strokeWidth={2} />
                ) : (
                  <Copy className="h-3.5 w-3.5" strokeWidth={1.8} />
                )}
                Copy
              </button>

              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 py-1.5 text-xs font-medium text-ink-secondary transition-[border-color,color] duration-150 hover:border-line-strong hover:text-ink cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" strokeWidth={1.8} />
                CSV
              </button>
            </>
          )}
        </div>
      </div>

      {partnerPanel}

      {/* Centered Segmented Filter Tabs */}
      <div className="mt-6 flex justify-center">
        <div
          ref={tabSlider.containerRef}
          role="tablist"
          aria-label="Filter shortlisted names"
          className="relative inline-flex max-w-full flex-wrap items-center justify-center gap-0.5 overflow-hidden rounded-[22px] bg-subtle p-1"
        >
          <span
            aria-hidden="true"
            style={tabSlider.indicatorStyle}
            className={`pointer-events-none absolute top-0 left-0 z-0 rounded-full bg-surface shadow-xs ${
              tabSlider.animated ? 'sliding-pill' : ''
            }`}
          />
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'top', label: '★ Top' },
              ...(hasPartner ? [{ id: 'matches' as const, label: 'Matches' }] : []),
              { id: 'girl', label: 'Girl' },
              { id: 'boy', label: 'Boy' },
              { id: 'unisex', label: 'Unisex' },
            ] as { id: ShortlistTab; label: string }[]
          ).map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                ref={tabSlider.setItemRef(t.id)}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onTabChange(t.id)}
                className={`relative z-10 whitespace-nowrap rounded-full px-3 py-1.5 text-xs transition-colors duration-200 cursor-pointer ${
                  active
                    ? t.id === 'matches'
                      ? 'font-semibold text-sage'
                      : 'font-semibold text-ink'
                    : 'font-medium text-ink-secondary hover:text-ink'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Stacked Stationery Rows */}
      {filteredItems.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-line bg-surface p-10 text-center">
          <p className="font-serif text-lg font-normal text-ink">{emptyMessage.title}</p>
          <p className="mt-1 text-xs text-ink-secondary">{emptyMessage.hint}</p>
          {hasExtraFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="mt-4 rounded-full border border-line bg-canvas px-4 py-2 text-xs font-medium text-ink transition-colors hover:border-line-strong cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div className="mt-5 space-y-2.5">
          {filteredItems.map(({ entry, item }) => {
            const isMutual = mutualMatchSet.has(item.id);

            return (
              <article
                key={item.id}
                className="list-row-perf flex items-center justify-between gap-4 rounded-2xl border border-line bg-surface px-5 py-3.5 sm:px-6 sm:py-4 transition-colors duration-150 hover:border-line-strong"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <h3 className="font-serif text-[21px] sm:text-[23px] font-normal leading-tight tracking-[-0.015em] text-ink">
                      {item.name}
                      {cleanSurname && (
                        <span className="ml-1.5 text-[16px] sm:text-[18px] text-ink-muted">
                          {cleanSurname}
                        </span>
                      )}
                    </h3>
                    {isMutual && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-sage-soft px-2 py-0.5 text-[10px] font-semibold text-sage">
                        <Sparkles className="h-2.5 w-2.5" />
                        Match
                      </span>
                    )}
                  </div>

                  <p className="mt-1 text-[13px] leading-relaxed text-ink-secondary">
                    “{item.meaning}”
                  </p>

                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-ink-muted">
                    <span>{item.origin}</span>
                    <span aria-hidden="true">·</span>
                    <span>{GENDER_LABEL[item.gender]}</span>
                    <span aria-hidden="true">·</span>
                    <PronounceButton item={item} variant="inline" />
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleToggleStar(item.id)}
                    aria-label={entry.superLiked ? 'Remove from Top Picks' : 'Mark as Top Pick'}
                    title={entry.superLiked ? 'Top Pick' : 'Mark as Top Pick'}
                    className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors duration-150 active:scale-92 cursor-pointer ${
                      entry.superLiked
                        ? 'bg-brass-soft text-brass'
                        : 'text-ink-muted hover:bg-subtle hover:text-brass'
                    }`}
                  >
                    <Star
                      onAnimationEnd={() => setPoppedStarId((cur) => (cur === item.id ? null : cur))}
                      className={`h-4 w-4 ${entry.superLiked ? 'fill-current' : ''} ${
                        poppedStarId === item.id ? 'animate-heart-pop' : ''
                      }`}
                      strokeWidth={1.8}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => onRemove(item.id)}
                    aria-label={`Remove ${item.name} from shortlist`}
                    title="Remove from shortlist"
                    className="flex h-9 w-9 items-center justify-center rounded-full text-ink-muted transition-colors duration-150 hover:bg-rose-soft hover:text-rose active:scale-92 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
