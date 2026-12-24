import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, Star, Undo2, X } from 'lucide-react';
import { ALL_NAMES, NAMES_BY_ID } from './data/names';
import { useAuth } from './hooks/useAuth';
import { useAnimatedPresence } from './hooks/useAnimatedPresence';
import { matchesFilters, useKindredStore } from './hooks/useKindredStore';
import { usePartnerSession, type PartnerNews } from './hooks/usePartnerSession';
import { AccountModal } from './components/AccountModal';
import { Header, type ActiveTab } from './components/Header';
import { OnboardingModal } from './components/OnboardingModal';
import { PartnerInviteModal } from './components/PartnerInviteModal';
import { SwipeDeck } from './components/SwipeDeck';
import { FilterDrawer } from './components/FilterDrawer';
import { ShortlistView, type ShortlistRow, type ShortlistTab } from './components/ShortlistView';
import { ExploreView } from './components/ExploreView';
import { MobileNav } from './components/MobileNav';
import type {
  BabyName,
  CulturalRegion,
  GenderFilter,
  PartnerSessionStatus,
  ShortlistEntry,
} from './types';
import { endPartnerSession } from './utils/partnerSession';

interface ToastState {
  id: number;
  message: string;
  tone?: 'default' | 'match' | 'top';
  undoEntry?: ShortlistEntry;
}

function matchMessage(name: string): string {
  return `It’s a Match! Both you & your partner shortlisted ${name}`;
}

const TAB_ORDER: Record<ActiveTab, number> = {
  discover: 0,
  shortlist: 1,
  explore: 2,
};

export default function App() {
  const auth = useAuth();
  const store = useKindredStore(auth.user?.id ?? null);
  const { resetFilters } = store;
  const { partnerList, partnerSession } = store.state;
  const hasPartner = Boolean(partnerList || partnerSession?.partnerJoined);
  const [activeTab, setActiveTab] = useState<ActiveTab>('discover');
  const [tabDirection, setTabDirection] = useState<'left' | 'right' | null>(null);
  const activeTabRef = useRef<ActiveTab>('discover');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [chosenShortlistTab, setShortlistTab] = useState<ShortlistTab>('all');
  const shortlistTab = chosenShortlistTab === 'matches' && !hasPartner ? 'all' : chosenShortlistTab;
  const [exploreQuery, setExploreQuery] = useState('');
  const [exploreGender, setExploreGender] = useState<GenderFilter>('all');
  const [accountOpen, setAccountOpen] = useState(false);
  const [shortlistPulse, setShortlistPulse] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [renderedToast, setRenderedToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const toastPresence = useAnimatedPresence(toast !== null, 200);

  const selectTab = useCallback(
    (next: ActiveTab) => {
      const prev = activeTabRef.current;
      if (prev === next) return;
      activeTabRef.current = next;
      setFiltersOpen(false);
      resetFilters();
      setExploreQuery('');
      setExploreGender('all');
      setShortlistTab('all');
      setTabDirection(TAB_ORDER[next] > TAB_ORDER[prev] ? 'right' : 'left');
      setActiveTab(next);
    },
    [resetFilters],
  );

  const { regions: filterRegions, letters: filterLetters } = store.state.filters;

  const shortlistAllItems = useMemo(() => {
    const rows: ShortlistRow[] = [];
    for (const entry of Object.values(store.state.shortlist)) {
      const item = NAMES_BY_ID.get(entry.id);
      if (item) rows.push({ entry, item });
    }
    return rows;
  }, [store.state.shortlist]);

  const shortlistRegionCounts = useMemo(() => {
    const counts: Partial<Record<CulturalRegion, number>> = {};
    for (const { item } of shortlistAllItems) {
      counts[item.region] = (counts[item.region] ?? 0) + 1;
    }
    return counts;
  }, [shortlistAllItems]);

  const shortlistDrawerFilteredItems = useMemo(() => {
    const shortlistFilters = {
      gender: 'all' as const,
      regions: filterRegions,
      letters: filterLetters,
    };
    return shortlistAllItems.filter(({ item }) => matchesFilters(item, shortlistFilters));
  }, [shortlistAllItems, filterRegions, filterLetters]);

  const shortlistVisibleItems = useMemo(() => {
    const list = shortlistDrawerFilteredItems.filter(({ entry, item }) => {
      if (shortlistTab === 'top' && !entry.superLiked) return false;
      if (shortlistTab === 'matches' && !store.partnerIdSet.has(item.id)) return false;
      if (shortlistTab === 'girl' && item.gender !== 'girl') return false;
      if (shortlistTab === 'boy' && item.gender !== 'boy') return false;
      if (shortlistTab === 'unisex' && item.gender !== 'unisex') return false;
      return true;
    });
    return list.sort((a, b) => b.entry.addedAt - a.entry.addedAt);
  }, [shortlistDrawerFilteredItems, shortlistTab, store.partnerIdSet]);

  const exploreMatches = useMemo(() => {
    const q = exploreQuery.trim().toLowerCase();
    const exploreFilters = {
      gender: exploreGender,
      regions: filterRegions,
      letters: filterLetters,
    };
    return ALL_NAMES.filter((item) => {
      if (!matchesFilters(item, exploreFilters)) return false;
      if (q) {
        const hay = `${item.name} ${item.origin} ${item.meaning} ${item.vibes.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => a.name.localeCompare(b.name));
  }, [exploreQuery, exploreGender, filterRegions, filterLetters]);

  const genderCounts = useMemo(() => {
    let girl = 0;
    let boy = 0;
    let unisex = 0;
    for (const n of ALL_NAMES) {
      if (n.gender === 'girl') girl++;
      else if (n.gender === 'boy') boy++;
      else unisex++;
    }
    return { girl, boy, unisex };
  }, []);

  const showToast = useCallback(
    (
      message: string,
      opts?: { tone?: 'default' | 'match' | 'top'; undoEntry?: ShortlistEntry },
    ) => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      const nextToast: ToastState = {
        id: Date.now(),
        message,
        tone: opts?.tone ?? 'default',
        undoEntry: opts?.undoEntry,
      };
      setToast(nextToast);
      setRenderedToast(nextToast);
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, opts?.undoEntry ? 4500 : 2800);
    },
    [],
  );

  const handleSwipe = useCallback(
    (item: BabyName, decision: 'like' | 'pass' | 'super') => {
      store.recordSwipe(item.id, decision);

      if (decision === 'like' || decision === 'super') {
        setShortlistPulse(false);
        requestAnimationFrame(() => setShortlistPulse(true));

        if (store.partnerIdSet.has(item.id)) {
          showToast(matchMessage(item.name), { tone: 'match' });
        } else if (decision === 'super') {
          showToast(`${item.name} saved to Top Picks`, { tone: 'top' });
        }
      }
    },
    [store, showToast],
  );

  const handleUndo = useCallback(() => {
    const restored = store.undoLastSwipe();
    if (restored) {
      showToast(`Brought back ${restored.name}`);
    }
  }, [store, showToast]);

  const handleRemoveFromShortlist = useCallback(
    (id: string) => {
      const removed = store.removeFromShortlist(id);
      if (removed) {
        showToast('Removed from shortlist', { undoEntry: removed });
      }
    },
    [store, showToast],
  );

  const { updatePartnerSession, closePartnerSession, closeInvite } = store;

  const handlePartnerStatus = useCallback(
    (sessionId: string, status: PartnerSessionStatus, news: PartnerNews) => {
      updatePartnerSession(sessionId, status);
      const count = news.newMatches.length;
      if (news.partnerJustJoined) {
        showToast(
          count > 0
            ? `Your partner joined! ${count} ${count === 1 ? 'match' : 'matches'} already`
            : 'Your partner joined your blind session',
          { tone: 'match' },
        );
      } else if (count === 1) {
        const name = NAMES_BY_ID.get(news.newMatches[0])?.name;
        if (name) showToast(matchMessage(name), { tone: 'match' });
      } else if (count > 1) {
        showToast(`${count} new matches with your partner!`, { tone: 'match' });
      }
    },
    [updatePartnerSession, showToast],
  );

  const handlePartnerSessionEnded = useCallback(
    (sessionId: string) => {
      const hasMatches = Boolean(partnerSession?.matchIds.length);
      closePartnerSession(sessionId);
      showToast(hasMatches ? 'Blind session ended. Your matches are saved' : 'Blind session ended');
    },
    [partnerSession, closePartnerSession, showToast],
  );

  const isShortlistReady = !auth.loading && store.cloudReady;
  const blindSession = usePartnerSession({
    session: partnerSession,
    shortlist: store.state.shortlist,
    ready: isShortlistReady,
    onBegin: store.beginPartnerSession,
    onStatus: handlePartnerStatus,
    onEnded: handlePartnerSessionEnded,
  });

  const { pendingInvite } = store;
  const isOwnInvite = pendingInvite !== null && pendingInvite.id === partnerSession?.id;

  const handleJoinSession = async () => {
    if (!pendingInvite) return { ok: true };
    const result = await blindSession.join(pendingInvite);
    if (!result.ok) return result;
    closeInvite();
    const { matchCount } = result;
    showToast(
      matchCount > 0
        ? `You’re in! ${matchCount} ${matchCount === 1 ? 'match' : 'matches'} already`
        : 'You’re in! Swipe to find names you both love',
      { tone: 'match' },
    );
    return { ok: true };
  };

  // Someone who opens their own invite, or one they already accepted, has nothing left to join
  useEffect(() => {
    if (!isOwnInvite) return;
    closeInvite();
    showToast(
      partnerSession?.invite
        ? 'This is your own invite. Send it to your partner'
        : 'You’re already in this blind session',
    );
  }, [isOwnInvite, partnerSession?.invite, closeInvite, showToast]);

  const handleOpenPartnerLink = (codeOrUrl: string): boolean => {
    const link = store.openPartnerLink(codeOrUrl);
    if (!link) {
      showToast('That does not look like a valid Kindred share link or code');
    } else if (link.kind === 'list') {
      setShortlistTab('matches');
      showToast(`Loaded ${link.ids.length} names from your partner!`);
    }
    return link !== null;
  };

  // Surface OAuth redirect feedback as a toast
  useEffect(() => {
    if (!auth.authNotice) return;
    showToast(auth.authNotice.message, {
      tone: auth.authNotice.tone === 'success' ? 'match' : 'default',
    });
    auth.clearAuthNotice();
  }, [auth.authNotice, auth.clearAuthNotice, showToast]);

  const handleSignOut = useCallback(async () => {
    await store.flushSyncBeforeSignOut();
    await auth.signOut();
    store.clearLocalData();
  }, [store, auth]);

  const handleDeleteAccount = useCallback(async () => {
    const result = await auth.deleteAccount();
    if (result.ok) {
      // The session holds a copy of this person's picks, so it goes too.
      if (partnerSession) void endPartnerSession(partnerSession);
      store.clearLocalData();
    }
    return result;
  }, [auth, store, partnerSession]);

  return (
    <div className="paper-bg flex min-h-dvh flex-col">
      <Header
        activeTab={activeTab}
        onSelectTab={selectTab}
        shortlistCount={store.shortlistCount}
        mutualMatchCount={store.mutualMatchIds.length}
        activeExtraFilterCount={store.activeExtraFilterCount}
        onOpenFilters={() => setFiltersOpen(true)}
        shortlistPulse={shortlistPulse}
        user={auth.user}
        accountsEnabled={auth.accountsEnabled}
        syncStatus={store.syncStatus}
        onOpenAccount={() => setAccountOpen(true)}
      />

      {/* Partner Import Banner */}
      {store.partnerImportBanner && (
        <div className="mx-auto mt-3 w-full max-w-xl px-4">
          <div className="animate-toast-in flex items-center justify-between gap-3 rounded-2xl border border-sage/25 bg-sage-soft px-4 py-2.5 text-xs font-medium text-ink">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0 text-sage" strokeWidth={1.8} />
              <span>{store.partnerImportBanner}</span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  selectTab('shortlist');
                  store.dismissPartnerBanner();
                }}
                className="rounded-full bg-sage-fill px-3 py-1 text-[11px] font-medium text-on-accent transition-colors hover:bg-sage-hover cursor-pointer"
              >
                View Matches
              </button>
              <button
                type="button"
                onClick={store.dismissPartnerBanner}
                aria-label="Dismiss banner"
                className="text-ink-secondary transition-colors hover:text-ink cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex flex-1 flex-col">
        <div
          key={activeTab}
          className={`flex flex-1 flex-col ${
            tabDirection === 'right'
              ? 'animate-tab-enter-right'
              : tabDirection === 'left'
                ? 'animate-tab-enter-left'
                : ''
          }`}
        >
          {activeTab === 'discover' && (
            <SwipeDeck
              deck={store.deck}
              matchingPoolCount={store.matchingPoolCount}
              gender={store.state.filters.gender}
              onSelectGender={store.setGender}
              surname={store.state.surname}
              canUndo={store.state.history.length > 0}
              lastSwipe={store.state.history[store.state.history.length - 1]}
              passedCount={store.passedCount}
              hasExtraFilters={store.activeExtraFilterCount > 0}
              onSwipe={handleSwipe}
              onUndo={handleUndo}
              onOpenFilters={() => setFiltersOpen(true)}
              onResetFilters={store.resetFilters}
              onResetPassed={() => {
                store.resetPassedNames();
                showToast('Passed names returned to your deck');
              }}
              onGoToShortlist={() => selectTab('shortlist')}
            />
          )}

          {activeTab === 'shortlist' && (
            <ShortlistView
              allItems={shortlistAllItems}
              filteredItems={shortlistVisibleItems}
              tab={shortlistTab}
              hasExtraFilters={store.activeExtraFilterCount > 0}
              surname={store.state.surname}
              mutualMatchIds={store.mutualMatchIds}
              hasPartner={hasPartner}
              partner={{
                partnerList,
                session: partnerSession,
                canStartSession: auth.accountsEnabled,
                isSessionUnreachable: blindSession.isUnreachable,
                onStartSession: blindSession.start,
                onEndSession: blindSession.end,
                onOpenLink: handleOpenPartnerLink,
                onClearList: () => {
                  store.clearPartnerList();
                  showToast('Removed partner comparison list');
                },
              }}
              onTabChange={setShortlistTab}
              onResetFilters={store.resetFilters}
              onToggleSuperLike={store.toggleSuperLike}
              onRemove={handleRemoveFromShortlist}
              onGoToDiscover={() => selectTab('discover')}
              onNotify={(msg) => showToast(msg)}
            />
          )}

          {activeTab === 'explore' && (
            <ExploreView
              matches={exploreMatches}
              query={exploreQuery}
              gender={exploreGender}
              hasExtraFilters={store.activeExtraFilterCount > 0}
              shortlist={store.state.shortlist}
              surname={store.state.surname}
              onQueryChange={setExploreQuery}
              onGenderChange={setExploreGender}
              onResetFilters={store.resetFilters}
              onToggleShortlist={store.toggleShortlistFromBrowse}
            />
          )}
        </div>
      </main>

      {/* Mobile Bottom Nav */}
      <MobileNav
        activeTab={activeTab}
        shortlistCount={store.shortlistCount}
        onSelectTab={selectTab}
      />

      {/* Filter Drawer */}
      <FilterDrawer
        isOpen={filtersOpen}
        filters={store.state.filters}
        surname={store.state.surname}
        matchingCount={
          activeTab === 'explore'
            ? exploreMatches.length
            : activeTab === 'shortlist'
              ? shortlistVisibleItems.length
              : store.deck.length
        }
        regionCounts={activeTab === 'shortlist' ? shortlistRegionCounts : undefined}
        onClose={() => setFiltersOpen(false)}
        onUpdateFilters={store.updateFilters}
        onResetFilters={store.resetFilters}
        onSetSurname={store.setSurname}
      />

      {/* First-visit quick onboarding */}
      {!store.state.hasOnboarded &&
        !auth.loading &&
        !(auth.user && store.syncStatus === 'syncing') &&
        !pendingInvite &&
        !accountOpen && (
          <OnboardingModal
            totalNames={ALL_NAMES.length}
            girlCount={genderCounts.girl}
            boyCount={genderCounts.boy}
            unisexCount={genderCounts.unisex}
            canSignIn={auth.accountsEnabled && !auth.user}
            onOpenSignIn={() => setAccountOpen(true)}
            onComplete={store.completeOnboarding}
          />
        )}

      {/* Invite to a blind session, opened from a partner's link */}
      <PartnerInviteModal
        isOpen={pendingInvite !== null && !isOwnInvite && isShortlistReady}
        shortlistCount={store.shortlistCount}
        leavesSession={Boolean(partnerSession?.partnerJoined)}
        onJoin={handleJoinSession}
        onClose={closeInvite}
      />

      {/* Account & Sync Modal */}
      <AccountModal
        isOpen={accountOpen}
        user={auth.user}
        accountsEnabled={auth.accountsEnabled}
        googleEnabled={auth.googleEnabled}
        passkeySupported={auth.passkeySupported}
        syncStatus={store.syncStatus}
        lastSyncedAt={store.lastSyncedAt}
        onClose={() => setAccountOpen(false)}
        onSignInWithGoogle={auth.signInWithGoogle}
        onLinkGoogle={auth.linkGoogle}
        onSignInWithPasskey={auth.signInWithPasskey}
        onRegisterPasskey={auth.registerPasskey}
        onDeletePasskey={auth.deletePasskey}
        onUpdateDisplayName={auth.updateDisplayName}
        onSyncNow={store.syncNow}
        onSignOut={handleSignOut}
        onDeleteAccount={handleDeleteAccount}
        onNotify={(msg) => showToast(msg)}
      />

      {/* Floating Toast */}
      {toastPresence.mounted && renderedToast && (
        <div
          className={`pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4 transition-all duration-200 ease-out ${
            activeTab === 'discover'
              ? 'bottom-[calc(8.5rem+var(--mobile-nav-pb))] md:bottom-24'
              : 'bottom-[calc(4.75rem+var(--mobile-nav-pb))] md:bottom-6'
          } ${
            toast !== null
              ? 'translate-y-0 scale-100 opacity-100'
              : 'translate-y-2.5 scale-95 opacity-0'
          }`}
        >
          <div
            key={renderedToast.id}
            role="status"
            className={`animate-toast-in pointer-events-auto flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium shadow-md ${
              renderedToast.tone === 'match'
                ? 'bg-sage-fill text-on-accent'
                : renderedToast.tone === 'top'
                  ? 'border border-brass/40 bg-stamp-brass text-ink'
                  : 'bg-ink text-canvas dark:border dark:border-line-strong dark:bg-surface dark:text-ink'
            }`}
          >
            {renderedToast.tone === 'match' && <Sparkles className="h-3.5 w-3.5 shrink-0" />}
            {renderedToast.tone === 'top' && (
              <Star className="h-3.5 w-3.5 shrink-0 fill-current text-brass" />
            )}
            <span>{renderedToast.message}</span>
            {renderedToast.undoEntry && (
              <button
                type="button"
                onClick={() => {
                  if (renderedToast.undoEntry) {
                    store.restoreToShortlist(renderedToast.undoEntry);
                    setToast(null);
                  }
                }}
                className={`ml-1 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                  renderedToast.tone === 'match'
                    ? 'bg-white/18 text-on-accent hover:bg-white/28'
                    : 'bg-white/16 text-canvas hover:bg-white/26 dark:bg-subtle dark:text-ink dark:hover:bg-line'
                }`}
              >
                <Undo2 className="h-3 w-3" />
                Undo
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
