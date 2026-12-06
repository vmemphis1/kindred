import { useMemo, useState } from 'react';
import {
  Check,
  Compass,
  Copy,
  Download,
  Heart,
  Link2,
  Pencil,
  Search,
  Sparkles,
  Star,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { NAMES_BY_ID } from '../data/names';
import { useSlidingIndicator } from '../hooks/useSlidingIndicator';
import { REGIONS, type BabyName, type ShortlistEntry } from '../types';
import { buildPartnerShareUrl, buildShortlistCsv, formatShortlistText } from '../utils/share';
import { PronounceButton } from './PronounceButton';

interface ShortlistViewProps {
  shortlist: Record<string, ShortlistEntry>;
  surname: string;
  partnerList?: { label: string; ids: string[]; importedAt: number };
  mutualMatchIds: string[];
  onToggleSuperLike: (id: string) => void;
  onUpdateNote: (id: string, note: string) => void;
  onRemove: (id: string) => void;
  onImportPartner: (codeOrUrl: string) => number;
  onClearPartner: () => void;
  onGoToDiscover: () => void;
  onNotify: (msg: string) => void;
}

type ShortlistTab = 'all' | 'top' | 'matches' | 'girl' | 'boy' | 'unisex';
type SortMode = 'newest' | 'top' | 'alpha' | 'shortest';

const REGION_META_MAP = new Map(REGIONS.map((r) => [r.id, r]));

const GENDER_STYLE: Record<BabyName['gender'], string> = {
  girl: 'bg-[#FDF0F0] text-[#A23D43] dark:bg-[#C95D63]/18 dark:text-[#F09EA3]',
  boy: 'bg-[#EEF5F9] text-[#29536B] dark:bg-[#4A89AD]/20 dark:text-[#93C7E6]',
  unisex: 'bg-[#EFF6F1] text-[#2F5D3D] dark:bg-[#4A7C59]/22 dark:text-[#9BD1AB]',
};

const SHORTLIST_TAB_TONE: Record<ShortlistTab, string> = {
  all: 'bg-[#1F1C19] dark:bg-[#F2EAE0]',
  top: 'bg-[#1F1C19] dark:bg-[#F2EAE0]',
  matches: 'bg-[#2E7D5B]',
  girl: 'bg-[#C95D63]',
  boy: 'bg-[#3B6E8C]',
  unisex: 'bg-[#4A7C59]',
};

export function ShortlistView({
  shortlist,
  surname,
  partnerList,
  mutualMatchIds,
  onToggleSuperLike,
  onUpdateNote,
  onRemove,
  onImportPartner,
  onClearPartner,
  onGoToDiscover,
  onNotify,
}: ShortlistViewProps) {
  const [tab, setTab] = useState<ShortlistTab>('all');
  const [sort, setSort] = useState<SortMode>('newest');
  const [query, setQuery] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [showPartnerPanel, setShowPartnerPanel] = useState(false);
  const [partnerInput, setPartnerInput] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [poppedStarId, setPoppedStarId] = useState<string | null>(null);

  const cleanSurname = surname.trim();
  const partnerIdSet = useMemo(() => new Set(partnerList?.ids ?? []), [partnerList]);

  const allItems = useMemo(() => {
    const rows: Array<{ entry: ShortlistEntry; item: BabyName }> = [];
    for (const entry of Object.values(shortlist)) {
      const item = NAMES_BY_ID.get(entry.id);
      if (item) rows.push({ entry, item });
    }
    return rows;
  }, [shortlist]);

  const topPicksCount = useMemo(
    () => allItems.filter((r) => r.entry.superLiked).length,
    [allItems],
  );

  const tabSlider = useSlidingIndicator<HTMLDivElement>(tab, [
    allItems.length,
    topPicksCount,
    mutualMatchIds.length,
    Boolean(partnerList),
  ]);

  const handleToggleStar = (id: string) => {
    onToggleSuperLike(id);
    setPoppedStarId(null);
    window.requestAnimationFrame(() => setPoppedStarId(id));
  };

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = allItems.filter(({ entry, item }) => {
      if (tab === 'top' && !entry.superLiked) return false;
      if (tab === 'matches' && !partnerIdSet.has(item.id)) return false;
      if (tab === 'girl' && item.gender !== 'girl') return false;
      if (tab === 'boy' && item.gender !== 'boy') return false;
      if (tab === 'unisex' && item.gender !== 'unisex') return false;

      if (q) {
        const hay = `${item.name} ${item.origin} ${item.meaning} ${entry.note ?? ''} ${item.vibes.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      if (sort === 'newest') return b.entry.addedAt - a.entry.addedAt;
      if (sort === 'top') {
        if (a.entry.superLiked !== b.entry.superLiked) return a.entry.superLiked ? -1 : 1;
        return b.entry.addedAt - a.entry.addedAt;
      }
      if (sort === 'alpha') return a.item.name.localeCompare(b.item.name);
      return a.item.name.length - b.item.name.length || a.item.name.localeCompare(b.item.name);
    });
  }, [allItems, tab, query, sort, partnerIdSet]);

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
      setTab('matches');
      onNotify(`Loaded ${count} names from your partner!`);
    } else {
      onNotify('That does not look like a valid Kindred share link or code');
    }
  };

  if (allItems.length === 0 && !partnerList) {
    return (
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center px-5 py-16 text-center pb-28">
        <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-[#F8EAE6] text-[#E06354] dark:bg-[#E06354]/16 dark:text-[#F07C6E]">
          <Heart className="h-7 w-7" />
        </div>
        <h2 className="mt-5 font-serif text-2xl font-semibold text-[#1F1C19] dark:text-[#F4EFE9]">
          Your shortlist is waiting
        </h2>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onGoToDiscover}
            className="inline-flex items-center gap-2 rounded-2xl bg-[#1F1C19] px-5 py-3 text-sm font-semibold text-[#FAF7F2] shadow-md transition-all duration-200 hover:bg-[#332E29] active:scale-[0.97] dark:bg-[#F2EAE0] dark:text-[#1A1614] dark:hover:bg-[#E4DACD] cursor-pointer"
          >
            <Compass className="h-4 w-4" />
            Start Discovering
          </button>
          <button
            type="button"
            onClick={() => setShowPartnerPanel((v) => !v)}
            className="inline-flex items-center gap-2 rounded-2xl border border-[#DFD5C7] bg-white px-4 py-3 text-sm font-semibold text-[#1F1C19] transition-all duration-200 hover:bg-[#FAF7F2] active:scale-[0.97] dark:border-[#362F2A] dark:bg-[#211D1A] dark:text-[#F4EFE9] dark:hover:border-[#524840] dark:hover:bg-[#2B2521] cursor-pointer"
          >
            <Users className="h-4 w-4" />
            Load Partner Link
          </button>
        </div>

        <div
          aria-hidden={!showPartnerPanel}
          className={`collapsible-grid grid w-full max-w-md ${
            showPartnerPanel
              ? 'mt-6 grid-rows-[1fr] opacity-100'
              : 'mt-0 grid-rows-[0fr] opacity-0 pointer-events-none'
          }`}
        >
          <div className="overflow-hidden">
            <form
              onSubmit={handleImportPartnerSubmit}
              className="rounded-2xl border border-[#E6DDD0] bg-white p-4 text-left shadow-sm dark:border-[#362F2A] dark:bg-[#211D1A]"
            >
              <label className="block text-xs font-semibold text-[#1F1C19] dark:text-[#F4EFE9]">
                Paste your partner’s Kindred share link
              </label>
              <div className="mt-2 flex gap-2">
                <input
                  type="text"
                  tabIndex={showPartnerPanel ? undefined : -1}
                  value={partnerInput}
                  onChange={(e) => setPartnerInput(e.target.value)}
                  placeholder="Paste link..."
                  className="flex-1 rounded-xl border border-[#E3D9CB] bg-[#FAF7F2] px-3 py-2 text-xs text-[#1F1C19] placeholder:text-[#A4988C] focus:border-[#E06354] focus:outline-none dark:border-[#3A322C] dark:bg-[#191513] dark:text-[#F4EFE9] dark:placeholder:text-[#8E8378] dark:focus:border-[#F07C6E]"
                />
                <button
                  type="submit"
                  tabIndex={showPartnerPanel ? undefined : -1}
                  className="rounded-xl bg-[#E06354] px-3.5 py-2 text-xs font-semibold text-white transition-all hover:bg-[#CD5446] active:scale-95 dark:hover:bg-[#E87263] cursor-pointer"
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

  return (
    <div className="mx-auto w-full max-w-4xl flex-1 px-3.5 pt-4 pb-24 sm:px-6 sm:pt-6 sm:pb-14">
      {/* Top Banner */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end sm:gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-[#1F1C19] dark:text-[#F4EFE9]">
            Your Shortlist
          </h1>
        </div>

        {/* Share & Export actions */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPartnerPanel((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all duration-200 active:scale-95 cursor-pointer ${
              showPartnerPanel || partnerList
                ? 'border-[#2E7D5B] bg-[#EFF6F1] text-[#225C43] dark:border-[#4BA87F] dark:bg-[#2E7D5B]/20 dark:text-[#96DAB9]'
                : 'border-[#E2D8C9] bg-white text-[#1F1C19] hover:border-[#CBBDAE] dark:border-[#362F2A] dark:bg-[#211D1A] dark:text-[#F4EFE9] dark:hover:border-[#524840] dark:hover:bg-[#2B2521]'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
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
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2D8C9] bg-white px-3.5 py-2 text-xs font-semibold text-[#1F1C19] transition-all duration-200 hover:border-[#CBBDAE] active:scale-95 dark:border-[#362F2A] dark:bg-[#211D1A] dark:text-[#F4EFE9] dark:hover:border-[#524840] dark:hover:bg-[#2B2521] cursor-pointer"
              >
                {copiedKey === 'text' ? (
                  <Check className="animate-badge-pop h-3.5 w-3.5 text-[#2E7D5B] dark:text-[#57C995]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                Copy List
              </button>

              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2D8C9] bg-white px-3.5 py-2 text-xs font-semibold text-[#1F1C19] transition-all duration-200 hover:border-[#CBBDAE] active:scale-95 dark:border-[#362F2A] dark:bg-[#211D1A] dark:text-[#F4EFE9] dark:hover:border-[#524840] dark:hover:bg-[#2B2521] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                CSV
              </button>
            </>
          )}
        </div>
      </div>

      {/* Zero-Login Partner Match Panel — smoothly expands & collapses */}
      <div
        aria-hidden={!showPartnerPanel}
        className={`collapsible-grid grid ${
          showPartnerPanel
            ? 'mt-5 grid-rows-[1fr] opacity-100'
            : 'mt-0 grid-rows-[0fr] opacity-0 pointer-events-none'
        }`}
      >
        <div className="overflow-hidden">
          <div className="rounded-2xl border border-[#D4E6DC] bg-[#F4FAF6] p-4 sm:p-5 dark:border-[#2E7D5B]/35 dark:bg-[#18261F]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold text-[#1D4E38] dark:text-[#B4E8CD]">
                  <Sparkles className="h-4 w-4 text-[#2E7D5B] dark:text-[#5AC092]" />
                  Partner Match
                </h2>
              </div>
              <button
                type="button"
                tabIndex={showPartnerPanel ? undefined : -1}
                onClick={() => setShowPartnerPanel(false)}
                aria-label="Close partner panel"
                className="text-[#466A59] transition-colors hover:text-[#1D4E38] dark:text-[#7BB89B] dark:hover:text-[#D0F2E1] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {/* Share your link */}
              <div className="rounded-xl border border-[#DCECE2] bg-white p-3.5 dark:border-[#2E7D5B]/28 dark:bg-[#211D1A]">
                <p className="text-xs font-semibold text-[#1F1C19] dark:text-[#F4EFE9]">1. Share your shortlist</p>
                <p className="mt-0.5 text-[11px] text-[#7A7065] dark:text-[#A99E93]">
                  Send a private link encoding your shortlisted names.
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
                  className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#2E7D5B] px-3 py-2 text-xs font-semibold text-white transition-all hover:bg-[#25664A] active:scale-[0.98] dark:hover:bg-[#36916A] disabled:opacity-40 cursor-pointer"
                >
                  {copiedKey === 'link' ? (
                    <Check className="animate-badge-pop h-3.5 w-3.5" />
                  ) : (
                    <Link2 className="h-3.5 w-3.5" />
                  )}
                  {copiedKey === 'link' ? 'Link Copied!' : 'Copy Partner Share Link'}
                </button>
              </div>

              {/* Load partner link */}
              <form
                onSubmit={handleImportPartnerSubmit}
                className="rounded-xl border border-[#DCECE2] bg-white p-3.5 dark:border-[#2E7D5B]/28 dark:bg-[#211D1A]"
              >
                <p className="text-xs font-semibold text-[#1F1C19] dark:text-[#F4EFE9]">2. Compare with partner</p>
                <p className="mt-0.5 text-[11px] text-[#7A7065] dark:text-[#A99E93]">
                  Paste their Kindred link to see mutual matches.
                </p>
                <div className="mt-3 flex gap-2">
                  <input
                    type="text"
                    tabIndex={showPartnerPanel ? undefined : -1}
                    value={partnerInput}
                    onChange={(e) => setPartnerInput(e.target.value)}
                    placeholder="Paste link or k1. code..."
                    className="min-w-0 flex-1 rounded-xl border border-[#E2D8C9] bg-[#FAF7F2] px-2.5 py-2 text-xs text-[#1F1C19] placeholder:text-[#A4988C] focus:border-[#2E7D5B] focus:outline-none dark:border-[#3A322C] dark:bg-[#191513] dark:text-[#F4EFE9] dark:placeholder:text-[#8E8378] dark:focus:border-[#4DB887]"
                  />
                  <button
                    type="submit"
                    tabIndex={showPartnerPanel ? undefined : -1}
                    className="shrink-0 rounded-xl bg-[#1F1C19] px-3 py-2 text-xs font-semibold text-white transition-all hover:bg-[#332E29] active:scale-95 dark:bg-[#F2EAE0] dark:text-[#1A1614] dark:hover:bg-[#E4DACD] cursor-pointer"
                  >
                    Load
                  </button>
                </div>
              </form>
            </div>

            {partnerList && (
              <div className="mt-3 flex items-center justify-between rounded-xl bg-white/80 px-3.5 py-2 text-xs text-[#2D5E46] dark:bg-[#211D1A]/85 dark:text-[#9CDAB9]">
                <span>
                  Partner shortlist active: <strong>{partnerList.ids.length}</strong> names (
                  <strong>{mutualMatchIds.length}</strong> mutual matches)
                </span>
                <button
                  type="button"
                  tabIndex={showPartnerPanel ? undefined : -1}
                  onClick={onClearPartner}
                  className="font-semibold text-[#B84638] hover:underline dark:text-[#F08275] cursor-pointer"
                >
                  Remove
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Filter tabs + Search + Sort */}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          ref={tabSlider.containerRef}
          role="tablist"
          aria-label="Filter shortlisted names"
          className="relative inline-flex flex-wrap items-center gap-0.5 self-start overflow-hidden rounded-[22px] border border-[#E5DCD0] bg-white/90 p-1 shadow-2xs dark:border-[#362F2A] dark:bg-[#211D1A]"
        >
          <span
            aria-hidden="true"
            style={tabSlider.indicatorStyle}
            className={`pointer-events-none absolute top-0 left-0 z-0 rounded-full shadow-xs ${
              tabSlider.animated ? 'sliding-pill' : ''
            } ${SHORTLIST_TAB_TONE[tab]}`}
          />
          {(
            [
              { id: 'all', label: `All (${allItems.length})` },
              { id: 'top', label: `★ Top Picks (${topPicksCount})` },
              ...(partnerList
                ? [{ id: 'matches' as const, label: `✨ Matches (${mutualMatchIds.length})` }]
                : []),
              { id: 'girl', label: 'Girl' },
              { id: 'boy', label: 'Boy' },
              { id: 'unisex', label: 'Unisex' },
            ] as { id: ShortlistTab; label: string }[]
          ).map((t) => {
            const active = tab === t.id;
            const activeTextClass =
              t.id === 'all' || t.id === 'top'
                ? 'text-white dark:text-[#1A1614]'
                : 'text-white';
            return (
              <button
                key={t.id}
                ref={tabSlider.setItemRef(t.id)}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.id)}
                className={`relative z-10 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition-colors duration-300 active:scale-[0.97] cursor-pointer ${
                  active
                    ? activeTextClass
                    : 'text-[#5D534A] hover:text-[#1F1C19] dark:text-[#CFC5BA] dark:hover:text-[#F4EFE9]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1 sm:w-52">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#9B8F83] dark:text-[#8E8378]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                  e.currentTarget.blur();
                }
              }}
              enterKeyHint="search"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              aria-label="Search saved names"
              placeholder="Search saved names..."
              className="w-full rounded-xl border border-[#E4DACE] bg-white py-2 pr-3 pl-8.5 text-xs text-[#1F1C19] placeholder:text-[#A4988C] focus:border-[#E06354] focus:outline-none dark:border-[#362F2A] dark:bg-[#211D1A] dark:text-[#F4EFE9] dark:placeholder:text-[#8E8378] dark:focus:border-[#F07C6E]"
            />
          </div>

          <select
            aria-label="Sort shortlisted names"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortMode)}
            className="rounded-xl border border-[#E4DACE] bg-white px-3 py-2 text-xs font-semibold text-[#4E463F] focus:border-[#E06354] focus:outline-none dark:border-[#362F2A] dark:bg-[#211D1A] dark:text-[#DDD4CA] dark:focus:border-[#F07C6E] cursor-pointer"
          >
            <option value="newest">Newest</option>
            <option value="top">Top Picks first</option>
            <option value="alpha">A → Z</option>
            <option value="shortest">Shortest</option>
          </select>
        </div>
      </div>

      {/* Cards Grid */}
      {filteredItems.length === 0 ? (
        <div className="mt-10 rounded-3xl border border-[#E9E0D2] bg-white/75 p-10 text-center dark:border-[#362F2A] dark:bg-[#211D1A]/85">
          <p className="font-serif text-lg font-semibold text-[#1F1C19] dark:text-[#F4EFE9]">
            No shortlisted names match this view
          </p>
          <p className="mt-1 text-xs text-[#7D7267] dark:text-[#A99E93]">
            Try switching tabs or clearing your search box.
          </p>
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {filteredItems.map(({ entry, item }) => {
            const regionMeta = REGION_META_MAP.get(item.region);
            const isMutual = partnerIdSet.has(item.id);
            const isEditing = editingNoteId === item.id;

            return (
              <article
                key={item.id}
                className={`group relative flex flex-col justify-between rounded-2xl border bg-white p-4 sm:p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md dark:bg-[#211D1A] dark:hover:shadow-black/35 ${
                  isMutual
                    ? 'border-[#A7D5BE] ring-1 ring-[#2E7D5B]/15 dark:border-[#3A8F6A]/65 dark:ring-[#3A8F6A]/25'
                    : entry.superLiked
                      ? 'border-[#EDD7A7] dark:border-[#C79033]/50'
                      : 'border-[#EAE2D6] dark:border-[#362F2A]'
                }`}
              >
                <div>
                  {/* Top Row */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-serif text-2xl font-semibold tracking-tight text-[#1F1C19] dark:text-[#F4EFE9]">
                          {item.name}
                          {cleanSurname && (
                            <span className="ml-1.5 font-medium text-[#8D8176] dark:text-[#9D9185]">
                              {cleanSurname}
                            </span>
                          )}
                        </h3>
                        {isMutual && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F6EE] px-2 py-0.5 text-[10px] font-bold text-[#226B4A] dark:bg-[#2E7D5B]/25 dark:text-[#8FDAB4]">
                            <Sparkles className="h-2.5 w-2.5" />
                            Match
                          </span>
                        )}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[#7A7065] dark:text-[#A99E93]">
                        <PronounceButton item={item} variant="inline" />
                        <span className="opacity-40">·</span>
                        <span className="inline-flex items-center gap-1 font-medium text-[#544B42] dark:text-[#CFC5BA]">
                          <span
                            className="h-1.5 w-1.5 rounded-full dark:brightness-125"
                            style={{ backgroundColor: regionMeta?.accent ?? '#E06354' }}
                          />
                          {item.origin}
                        </span>
                      </div>
                    </div>

                    {/* Action Icons */}
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleToggleStar(item.id)}
                        aria-label={entry.superLiked ? 'Remove from Top Picks' : 'Mark as Top Pick'}
                        title={entry.superLiked ? 'Top Pick' : 'Mark as Top Pick'}
                        className={`flex h-8 w-8 items-center justify-center rounded-full transition-all duration-200 active:scale-90 cursor-pointer ${
                          entry.superLiked
                            ? 'bg-[#FEF6E4] text-[#D4942A] dark:bg-[#D4942A]/20 dark:text-[#F0BC59]'
                            : 'text-[#B5AAA0] hover:bg-[#FAF7F2] hover:text-[#D4942A] dark:text-[#786E64] dark:hover:bg-[#2C2622] dark:hover:text-[#F0BC59]'
                        }`}
                      >
                        <Star
                          onAnimationEnd={() => setPoppedStarId((cur) => (cur === item.id ? null : cur))}
                          className={`h-4 w-4 ${entry.superLiked ? 'fill-current' : ''} ${
                            poppedStarId === item.id ? 'animate-heart-pop' : ''
                          }`}
                        />
                      </button>

                      <button
                        type="button"
                        onClick={() => onRemove(item.id)}
                        aria-label={`Remove ${item.name} from shortlist`}
                        title="Remove from shortlist"
                        className="flex h-8 w-8 items-center justify-center rounded-full text-[#B5AAA0] transition-all duration-200 hover:bg-[#FDF1F0] hover:text-[#C45549] active:scale-90 dark:text-[#786E64] dark:hover:bg-[#D96B5E]/18 dark:hover:text-[#F08275] cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Meaning */}
                  <p className="mt-3 rounded-xl bg-[#FAF7F2] px-3.5 py-2.5 font-serif text-[15px] leading-snug text-[#352F2A] dark:bg-[#28231E] dark:text-[#E7DFD6]">
                    “{item.meaning}”
                  </p>

                  {/* Badges */}
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${GENDER_STYLE[item.gender]}`}
                    >
                      {item.gender}
                    </span>
                    {item.vibes.map((v) => (
                      <span
                        key={v}
                        className="rounded-full bg-[#F4EEE6] px-2.5 py-0.5 text-[11px] font-medium text-[#6A6056] dark:bg-[#2C2622] dark:text-[#CFC5BA]"
                      >
                        {v}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Personal Note */}
                <div className="mt-3.5 border-t border-[#F3ECE2] pt-3 dark:border-[#2F2925]">
                  {isEditing ? (
                    <div className="animate-pop-in flex items-center gap-2">
                      <input
                        type="text"
                        autoFocus
                        value={noteDraft}
                        onChange={(e) => setNoteDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            onUpdateNote(item.id, noteDraft.trim());
                            setEditingNoteId(null);
                          } else if (e.key === 'Escape') {
                            setEditingNoteId(null);
                          }
                        }}
                        placeholder="Add a personal note (e.g. middle name ideas)"
                        maxLength={140}
                        className="min-w-0 flex-1 rounded-lg border border-[#DFD5C7] bg-[#FAF7F2] px-2.5 py-1.5 text-xs text-[#1F1C19] placeholder:text-[#A4988C] focus:border-[#E06354] focus:outline-none dark:border-[#3A322C] dark:bg-[#191513] dark:text-[#F4EFE9] dark:placeholder:text-[#8E8378] dark:focus:border-[#F07C6E]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateNote(item.id, noteDraft.trim());
                          setEditingNoteId(null);
                        }}
                        className="rounded-lg bg-[#1F1C19] px-2.5 py-1.5 text-[11px] font-semibold text-white dark:bg-[#F2EAE0] dark:text-[#1A1614] cursor-pointer"
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingNoteId(item.id);
                        setNoteDraft(entry.note ?? '');
                      }}
                      className="flex w-full items-center gap-1.5 text-left text-xs text-[#8C8177] hover:text-[#1F1C19] dark:text-[#9D9185] dark:hover:text-[#F4EFE9] cursor-pointer"
                    >
                      <Pencil className="h-3 w-3 shrink-0" />
                      <span className={entry.note ? 'text-[#47403A] dark:text-[#DDD4CA]' : 'italic'}>
                        {entry.note || 'Add a personal note...'}
                      </span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
