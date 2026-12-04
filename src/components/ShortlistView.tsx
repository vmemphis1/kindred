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
  Volume2,
  X,
} from 'lucide-react';
import { NAMES_BY_ID } from '../data/names';
import { REGIONS, type BabyName, type ShortlistEntry } from '../types';
import { buildPartnerShareUrl, buildShortlistCsv, formatShortlistText } from '../utils/share';
import { canSpeak, speakName } from '../utils/speech';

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
  girl: 'bg-[#FDF0F0] text-[#A23D43]',
  boy: 'bg-[#EEF5F9] text-[#29536B]',
  unisex: 'bg-[#EFF6F1] text-[#2F5D3D]',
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

  const speechAvailable = canSpeak();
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
        <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-[#F8EAE6] text-[#E06354]">
          <Heart className="h-7 w-7" />
        </div>
        <h2 className="mt-5 font-serif text-2xl font-semibold text-[#1F1C19]">
          Your shortlist is waiting
        </h2>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-[#6E655D]">
          Swipe right on names you love — or swipe up for Top Picks. Everything is saved automatically in your browser with no account needed.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onGoToDiscover}
            className="inline-flex items-center gap-2 rounded-2xl bg-[#1F1C19] px-5 py-3 text-sm font-semibold text-[#FAF7F2] shadow-md transition-all hover:bg-[#332E29] cursor-pointer"
          >
            <Compass className="h-4 w-4" />
            Start Discovering
          </button>
          <button
            type="button"
            onClick={() => setShowPartnerPanel((v) => !v)}
            className="inline-flex items-center gap-2 rounded-2xl border border-[#DFD5C7] bg-white px-4 py-3 text-sm font-semibold text-[#1F1C19] hover:bg-[#FAF7F2] cursor-pointer"
          >
            <Users className="h-4 w-4" />
            Load Partner Link
          </button>
        </div>

        {showPartnerPanel && (
          <form
            onSubmit={handleImportPartnerSubmit}
            className="mt-6 w-full max-w-md rounded-2xl border border-[#E6DDD0] bg-white p-4 text-left shadow-sm"
          >
            <label className="block text-xs font-semibold text-[#1F1C19]">
              Paste your partner’s Kindred share link or code
            </label>
            <div className="mt-2 flex gap-2">
              <input
                type="text"
                value={partnerInput}
                onChange={(e) => setPartnerInput(e.target.value)}
                placeholder="https://...#partner=k1...."
                className="flex-1 rounded-xl border border-[#E3D9CB] bg-[#FAF7F2] px-3 py-2 text-xs text-[#1F1C19] focus:border-[#E06354] focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#E06354] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#CD5446] cursor-pointer"
              >
                Compare
              </button>
            </div>
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-4xl flex-1 px-4 pt-6 pb-28 sm:px-6 sm:pb-14">
      {/* Top Banner */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-[#1F1C19]">
            Your Shortlist
          </h1>
          <p className="mt-1 text-sm text-[#6E655D]">
            {allItems.length} saved {allItems.length === 1 ? 'name' : 'names'}
            {topPicksCount > 0 && ` · ${topPicksCount} Top ${topPicksCount === 1 ? 'Pick' : 'Picks'}`}
            {partnerList && ` · ${mutualMatchIds.length} mutual ${mutualMatchIds.length === 1 ? 'match' : 'matches'}`}
            {' · '}Stored locally in this browser
          </p>
        </div>

        {/* Share & Export actions */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPartnerPanel((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
              showPartnerPanel || partnerList
                ? 'border-[#2E7D5B] bg-[#EFF6F1] text-[#225C43]'
                : 'border-[#E2D8C9] bg-white text-[#1F1C19] hover:border-[#CBBDAE]'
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
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2D8C9] bg-white px-3.5 py-2 text-xs font-semibold text-[#1F1C19] hover:border-[#CBBDAE] cursor-pointer"
              >
                {copiedKey === 'text' ? (
                  <Check className="h-3.5 w-3.5 text-[#2E7D5B]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                Copy List
              </button>

              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2D8C9] bg-white px-3.5 py-2 text-xs font-semibold text-[#1F1C19] hover:border-[#CBBDAE] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                CSV
              </button>
            </>
          )}
        </div>
      </div>

      {/* Zero-Login Partner Match Panel */}
      {showPartnerPanel && (
        <div className="animate-float-up mt-5 rounded-2xl border border-[#D4E6DC] bg-[#F4FAF6] p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold text-[#1D4E38]">
                <Sparkles className="h-4 w-4 text-[#2E7D5B]" />
                Zero-Login Partner Match
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#466A59]">
                Share your shortlist link with your partner — or paste theirs below — to instantly reveal names you both loved. Everything stays private in your browser.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowPartnerPanel(false)}
              aria-label="Close partner panel"
              className="text-[#466A59] hover:text-[#1D4E38] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {/* Share your link */}
            <div className="rounded-xl border border-[#DCECE2] bg-white p-3.5">
              <p className="text-xs font-semibold text-[#1F1C19]">1. Share your shortlist</p>
              <p className="mt-0.5 text-[11px] text-[#7A7065]">
                Sends a private link encoding your {allItems.length} shortlisted names.
              </p>
              <button
                type="button"
                disabled={allItems.length === 0}
                onClick={() =>
                  copyWithFeedback(
                    'link',
                    buildPartnerShareUrl(Object.keys(shortlist)),
                    'Partner match link copied!',
                  )
                }
                className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#2E7D5B] px-3 py-2 text-xs font-semibold text-white transition-all hover:bg-[#25664A] disabled:opacity-40 cursor-pointer"
              >
                {copiedKey === 'link' ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Link2 className="h-3.5 w-3.5" />
                )}
                {copiedKey === 'link' ? 'Link Copied!' : 'Copy Partner Share Link'}
              </button>
            </div>

            {/* Load partner link */}
            <form
              onSubmit={handleImportPartnerSubmit}
              className="rounded-xl border border-[#DCECE2] bg-white p-3.5"
            >
              <p className="text-xs font-semibold text-[#1F1C19]">2. Compare with partner</p>
              <p className="mt-0.5 text-[11px] text-[#7A7065]">
                Paste their Kindred link or code to see Mutual Matches.
              </p>
              <div className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={partnerInput}
                  onChange={(e) => setPartnerInput(e.target.value)}
                  placeholder="Paste link or k1. code..."
                  className="min-w-0 flex-1 rounded-xl border border-[#E2D8C9] bg-[#FAF7F2] px-2.5 py-2 text-xs text-[#1F1C19] focus:border-[#2E7D5B] focus:outline-none"
                />
                <button
                  type="submit"
                  className="shrink-0 rounded-xl bg-[#1F1C19] px-3 py-2 text-xs font-semibold text-white hover:bg-[#332E29] cursor-pointer"
                >
                  Load
                </button>
              </div>
            </form>
          </div>

          {partnerList && (
            <div className="mt-3 flex items-center justify-between rounded-xl bg-white/80 px-3.5 py-2 text-xs text-[#2D5E46]">
              <span>
                Partner shortlist active: <strong>{partnerList.ids.length}</strong> names (
                <strong>{mutualMatchIds.length}</strong> mutual matches)
              </span>
              <button
                type="button"
                onClick={onClearPartner}
                className="font-semibold text-[#B84638] hover:underline cursor-pointer"
              >
                Remove
              </button>
            </div>
          )}
        </div>
      )}

      {/* Filter tabs + Search + Sort */}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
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
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? t.id === 'matches'
                      ? 'bg-[#2E7D5B] text-white'
                      : 'bg-[#1F1C19] text-white'
                    : 'border border-[#E5DCD0] bg-white text-[#5D534A] hover:border-[#CBBDAE]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-52">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#9B8F83]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search saved names..."
              className="w-full rounded-xl border border-[#E4DACE] bg-white py-2 pr-3 pl-8.5 text-xs text-[#1F1C19] placeholder:text-[#A4988C] focus:border-[#E06354] focus:outline-none"
            />
          </div>

          <select
            aria-label="Sort shortlisted names"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortMode)}
            className="rounded-xl border border-[#E4DACE] bg-white px-3 py-2 text-xs font-semibold text-[#4E463F] focus:border-[#E06354] focus:outline-none cursor-pointer"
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
        <div className="mt-10 rounded-3xl border border-[#E9E0D2] bg-white/75 p-10 text-center">
          <p className="font-serif text-lg font-semibold text-[#1F1C19]">
            No shortlisted names match this view
          </p>
          <p className="mt-1 text-xs text-[#7D7267]">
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
                className={`group relative flex flex-col justify-between rounded-2xl border bg-white p-5 transition-all hover:shadow-md ${
                  isMutual
                    ? 'border-[#A7D5BE] ring-1 ring-[#2E7D5B]/15'
                    : entry.superLiked
                      ? 'border-[#EDD7A7]'
                      : 'border-[#EAE2D6]'
                }`}
              >
                <div>
                  {/* Top Row */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-serif text-2xl font-semibold tracking-tight text-[#1F1C19]">
                          {item.name}
                          {cleanSurname && (
                            <span className="ml-1.5 font-normal italic text-[#8D8176]">
                              {cleanSurname}
                            </span>
                          )}
                        </h3>
                        {isMutual && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F6EE] px-2 py-0.5 text-[10px] font-bold text-[#226B4A]">
                            <Sparkles className="h-2.5 w-2.5" />
                            Match
                          </span>
                        )}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[#7A7065]">
                        <span>/{item.pronunciation}/</span>
                        {speechAvailable && (
                          <button
                            type="button"
                            onClick={() =>
                              speakName(cleanSurname ? `${item.name} ${cleanSurname}` : item.name)
                            }
                            aria-label={`Hear ${item.name}`}
                            className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[#8E8377] hover:bg-[#F3ECE2] hover:text-[#1F1C19] cursor-pointer"
                          >
                            <Volume2 className="h-3 w-3" />
                          </button>
                        )}
                        <span className="opacity-40">·</span>
                        <span className="inline-flex items-center gap-1 font-medium text-[#544B42]">
                          <span
                            className="h-1.5 w-1.5 rounded-full"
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
                        onClick={() => onToggleSuperLike(item.id)}
                        aria-label={entry.superLiked ? 'Remove from Top Picks' : 'Mark as Top Pick'}
                        title={entry.superLiked ? 'Top Pick' : 'Mark as Top Pick'}
                        className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors cursor-pointer ${
                          entry.superLiked
                            ? 'bg-[#FEF6E4] text-[#D4942A]'
                            : 'text-[#B5AAA0] hover:bg-[#FAF7F2] hover:text-[#D4942A]'
                        }`}
                      >
                        <Star className={`h-4 w-4 ${entry.superLiked ? 'fill-current' : ''}`} />
                      </button>

                      <button
                        type="button"
                        onClick={() => onRemove(item.id)}
                        aria-label={`Remove ${item.name} from shortlist`}
                        title="Remove from shortlist"
                        className="flex h-8 w-8 items-center justify-center rounded-full text-[#B5AAA0] transition-colors hover:bg-[#FDF1F0] hover:text-[#C45549] cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Meaning */}
                  <p className="mt-3 rounded-xl bg-[#FAF7F2] px-3.5 py-2.5 font-serif text-[15px] leading-snug text-[#352F2A]">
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
                        className="rounded-full bg-[#F4EEE6] px-2.5 py-0.5 text-[11px] font-medium text-[#6A6056]"
                      >
                        {v}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Personal Note */}
                <div className="mt-3.5 border-t border-[#F3ECE2] pt-3">
                  {isEditing ? (
                    <div className="flex items-center gap-2">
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
                        placeholder="Add a personal note (e.g. middle name ideas)..."
                        maxLength={140}
                        className="min-w-0 flex-1 rounded-lg border border-[#DFD5C7] bg-[#FAF7F2] px-2.5 py-1.5 text-xs text-[#1F1C19] focus:border-[#E06354] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateNote(item.id, noteDraft.trim());
                          setEditingNoteId(null);
                        }}
                        className="rounded-lg bg-[#1F1C19] px-2.5 py-1.5 text-[11px] font-semibold text-white cursor-pointer"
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
                      className="flex w-full items-center gap-1.5 text-left text-xs text-[#8C8177] hover:text-[#1F1C19] cursor-pointer"
                    >
                      <Pencil className="h-3 w-3 shrink-0" />
                      <span className={entry.note ? 'text-[#47403A]' : 'italic'}>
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
