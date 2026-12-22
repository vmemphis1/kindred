import { useMemo, useState } from 'react';
import {
  Check,
  Compass,
  Copy,
  Download,
  Link2,
  Sparkles,
  Star,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useSlidingIndicator } from '../hooks/useSlidingIndicator';
import type { BabyName, ShortlistEntry } from '../types';
import { buildPartnerShareUrl, buildShortlistCsv, formatShortlistText } from '../utils/share';
import { BrandMark } from './BrandMark';
import { PronounceButton } from './PronounceButton';

export interface ShortlistRow {
  entry: ShortlistEntry;
  item: BabyName;
}

export type ShortlistTab = 'all' | 'top' | 'matches' | 'girl' | 'boy' | 'unisex';

interface ShortlistViewProps {
  shortlist: Record<string, ShortlistEntry>;
  allItems: ShortlistRow[];
  drawerFilteredItems: ShortlistRow[];
  filteredItems: ShortlistRow[];
  tab: ShortlistTab;
  hasExtraFilters: boolean;
  surname: string;
  partnerList?: { label: string; ids: string[]; importedAt: number };
  mutualMatchIds: string[];
  onTabChange: (tab: ShortlistTab) => void;
  onResetFilters: () => void;
  onToggleSuperLike: (id: string) => void;
  onRemove: (id: string) => void;
  onImportPartner: (codeOrUrl: string) => number;
  onClearPartner: () => void;
  onGoToDiscover: () => void;
  onNotify: (msg: string) => void;
}

const GENDER_LABEL: Record<BabyName['gender'], string> = {
  girl: 'Girl',
  boy: 'Boy',
  unisex: 'Unisex',
};

export function ShortlistView({
  shortlist,
  allItems,
  drawerFilteredItems,
  filteredItems,
  tab,
  hasExtraFilters,
  surname,
  partnerList,
  mutualMatchIds,
  onTabChange,
  onResetFilters,
  onToggleSuperLike,
  onRemove,
  onImportPartner,
  onClearPartner,
  onGoToDiscover,
  onNotify,
}: ShortlistViewProps) {
  const [showPartnerPanel, setShowPartnerPanel] = useState(false);
  const [partnerInput, setPartnerInput] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [poppedStarId, setPoppedStarId] = useState<string | null>(null);

  const cleanSurname = surname.trim();
  const partnerIdSet = useMemo(() => new Set(partnerList?.ids ?? []), [partnerList]);

  const topPicksCount = useMemo(
    () => drawerFilteredItems.filter((r) => r.entry.superLiked).length,
    [drawerFilteredItems],
  );

  const filteredMatchesCount = useMemo(
    () => drawerFilteredItems.filter((r) => partnerIdSet.has(r.item.id)).length,
    [drawerFilteredItems, partnerIdSet],
  );

  const tabSlider = useSlidingIndicator<HTMLDivElement>(tab, [
    drawerFilteredItems.length,
    topPicksCount,
    filteredMatchesCount,
    Boolean(partnerList),
  ]);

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

  const handleImportPartnerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const count = onImportPartner(partnerInput);
    if (count > 0) {
      setPartnerInput('');
      setShowPartnerPanel(false);
      onTabChange('matches');
      onNotify(`Loaded ${count} names from your partner!`);
    } else {
      onNotify('That does not look like a valid Kindred share link or code');
    }
  };

  if (allItems.length === 0 && !partnerList) {
    return (
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-5 py-16 pb-28 text-center">
        <BrandMark className="h-9 w-9 text-rose" />
        <h1 className="mt-4 font-serif text-[28px] sm:text-[32px] font-normal tracking-[-0.02em] text-ink">
          Your shortlist is waiting
        </h1>
        <p className="mt-2 text-sm text-ink-secondary">
          Swipe right on names you love, or load a partner’s list to see matches.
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
            Load Partner Link
          </button>
        </div>

        <div
          aria-hidden={!showPartnerPanel}
          className={`collapsible-grid grid w-full max-w-sm ${
            showPartnerPanel
              ? 'mt-5 grid-rows-[1fr] opacity-100'
              : 'mt-0 grid-rows-[0fr] opacity-0 pointer-events-none'
          }`}
        >
          <div className="overflow-hidden">
            <form
              onSubmit={handleImportPartnerSubmit}
              className="rounded-2xl border border-line bg-surface p-4 text-left"
            >
              <label className="block text-xs font-medium text-ink">
                Paste your partner’s Kindred share link
              </label>
              <div className="mt-2.5 flex gap-2">
                <input
                  type="text"
                  tabIndex={showPartnerPanel ? undefined : -1}
                  value={partnerInput}
                  onChange={(e) => setPartnerInput(e.target.value)}
                  placeholder="Paste link..."
                  className="min-w-0 flex-1 rounded-full border border-line bg-canvas px-3.5 py-2 text-xs text-ink placeholder:text-ink-muted focus:border-sage focus:outline-none focus:ring-2 focus:ring-sage/15"
                />
                <button
                  type="submit"
                  tabIndex={showPartnerPanel ? undefined : -1}
                  className="rounded-full bg-sage-fill px-4 py-2 text-xs font-medium text-on-accent transition-colors hover:bg-sage-hover cursor-pointer"
                >
                  Compare
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const subtitle = partnerList
    ? `${mutualMatchIds.length} mutual ${mutualMatchIds.length === 1 ? 'match' : 'matches'} · ${allItems.length} saved`
    : `${allItems.length} saved ${allItems.length === 1 ? 'name' : 'names'}`;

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
              showPartnerPanel || partnerList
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

      {/* Zero-Login Partner Match Panel */}
      <div
        aria-hidden={!showPartnerPanel}
        className={`collapsible-grid grid ${
          showPartnerPanel
            ? 'mt-5 grid-rows-[1fr] opacity-100'
            : 'mt-0 grid-rows-[0fr] opacity-0 pointer-events-none'
        }`}
      >
        <div className="overflow-hidden">
          <div className="rounded-2xl border border-sage/25 bg-sage-soft p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-xs font-semibold tracking-wide text-sage uppercase">
                <Sparkles className="h-3.5 w-3.5" strokeWidth={1.8} />
                Partner Match
              </h2>
              <button
                type="button"
                tabIndex={showPartnerPanel ? undefined : -1}
                onClick={() => setShowPartnerPanel(false)}
                aria-label="Close partner panel"
                className="text-ink-secondary transition-colors hover:text-ink cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-line bg-surface p-3.5">
                <p className="text-xs font-semibold text-ink">1. Share your shortlist</p>
                <p className="mt-0.5 text-[11px] text-ink-secondary">
                  Send a private link encoding your saved names.
                </p>
                <button
                  type="button"
                  tabIndex={showPartnerPanel ? undefined : -1}
                  disabled={allItems.length === 0}
                  onClick={() =>
                    copyWithFeedback(
                      'link',
                      buildPartnerShareUrl(Object.keys(shortlist)),
                      'Partner match link copied!',
                    )
                  }
                  className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-sage-fill px-3 py-2 text-xs font-medium text-on-accent transition-colors hover:bg-sage-hover disabled:opacity-40 cursor-pointer"
                >
                  {copiedKey === 'link' ? (
                    <Check className="animate-badge-pop h-3.5 w-3.5" />
                  ) : (
                    <Link2 className="h-3.5 w-3.5" />
                  )}
                  {copiedKey === 'link' ? 'Link Copied!' : 'Copy Share Link'}
                </button>
              </div>

              <form
                onSubmit={handleImportPartnerSubmit}
                className="rounded-xl border border-line bg-surface p-3.5"
              >
                <p className="text-xs font-semibold text-ink">2. Compare with partner</p>
                <p className="mt-0.5 text-[11px] text-ink-secondary">
                  Paste their Kindred link to see mutual matches.
                </p>
                <div className="mt-3 flex gap-2">
                  <input
                    type="text"
                    tabIndex={showPartnerPanel ? undefined : -1}
                    value={partnerInput}
                    onChange={(e) => setPartnerInput(e.target.value)}
                    placeholder="Paste link or k1. code..."
                    className="min-w-0 flex-1 rounded-full border border-line bg-canvas px-3 py-1.5 text-xs text-ink placeholder:text-ink-muted focus:border-sage focus:outline-none"
                  />
                  <button
                    type="submit"
                    tabIndex={showPartnerPanel ? undefined : -1}
                    className="shrink-0 rounded-full bg-ink px-3.5 py-1.5 text-xs font-medium text-canvas transition-opacity hover:opacity-85 cursor-pointer"
                  >
                    Load
                  </button>
                </div>
              </form>
            </div>

            {partnerList && (
              <div className="mt-3 flex items-center justify-between rounded-xl bg-surface px-3.5 py-2 text-xs text-ink-secondary">
                <span>
                  Partner list active: <strong className="text-ink">{partnerList.ids.length}</strong> names (
                  <strong className="text-sage">{mutualMatchIds.length}</strong> mutual)
                </span>
                <button
                  type="button"
                  tabIndex={showPartnerPanel ? undefined : -1}
                  onClick={onClearPartner}
                  className="font-medium text-rose hover:underline cursor-pointer"
                >
                  Remove
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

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
              { id: 'all', label: `All (${drawerFilteredItems.length})` },
              { id: 'top', label: `★ Top (${topPicksCount})` },
              ...(partnerList
                ? [{ id: 'matches' as const, label: `Matches (${filteredMatchesCount})` }]
                : []),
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
                className={`relative z-10 whitespace-nowrap rounded-full px-3 py-1.5 text-xs tabular-nums transition-colors duration-200 cursor-pointer ${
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
          <p className="font-serif text-lg font-normal text-ink">
            {hasExtraFilters
              ? 'No shortlisted names match your filters'
              : 'No shortlisted names match this view'}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            {hasExtraFilters
              ? 'Try switching tabs or resetting your active filters.'
              : 'Try switching to another tab.'}
          </p>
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
            const isMutual = partnerIdSet.has(item.id);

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
