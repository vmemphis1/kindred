import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, Undo2, X } from 'lucide-react';
import { ALL_NAMES } from './data/names';
import { useAuth } from './hooks/useAuth';
import { useKindredStore } from './hooks/useKindredStore';
import { AccountModal } from './components/AccountModal';
import { Header, type ActiveTab } from './components/Header';
import { OnboardingModal } from './components/OnboardingModal';
import { SwipeDeck } from './components/SwipeDeck';
import { FilterDrawer } from './components/FilterDrawer';
import { ShortlistView } from './components/ShortlistView';
import { ExploreView } from './components/ExploreView';
import { MobileNav } from './components/MobileNav';
import type { BabyName, ShortlistEntry } from './types';

interface ToastState {
  id: number;
  message: string;
  tone?: 'default' | 'match';
  undoEntry?: ShortlistEntry;
}

export default function App() {
  const auth = useAuth();
  const store = useKindredStore(auth.user?.id ?? null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('discover');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [shortlistPulse, setShortlistPulse] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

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
    (message: string, opts?: { tone?: 'default' | 'match'; undoEntry?: ShortlistEntry }) => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({
        id: Date.now(),
        message,
        tone: opts?.tone ?? 'default',
        undoEntry: opts?.undoEntry,
      });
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
          showToast(`It’s a Match! Both you & your partner shortlisted ${item.name}`, {
            tone: 'match',
          });
        } else if (decision === 'super') {
          showToast(`★ ${item.name} added to your Top Picks`);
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
      store.clearLocalData();
    }
    return result;
  }, [auth, store]);

  return (
    <div className="paper-bg flex min-h-dvh flex-col">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        gender={store.state.filters.gender}
        onSelectGender={store.setGender}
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
          <div className="animate-float-up flex items-center justify-between gap-3 rounded-2xl border border-[#B8DEC9] bg-[#EEF8F2] px-4 py-2.5 text-xs font-medium text-[#1D563B] shadow-xs dark:border-[#2E7D5B]/45 dark:bg-[#192B22] dark:text-[#A5DFC1]">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0 text-[#2E7D5B] dark:text-[#57BA8E]" />
              <span>{store.partnerImportBanner}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('shortlist');
                  store.dismissPartnerBanner();
                }}
                className="rounded-lg bg-[#2E7D5B] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#25664A] dark:hover:bg-[#36916A] cursor-pointer"
              >
                View Matches
              </button>
              <button
                type="button"
                onClick={store.dismissPartnerBanner}
                aria-label="Dismiss banner"
                className="text-[#2E7D5B] hover:text-[#174630] dark:text-[#6EC7A0] dark:hover:text-[#CBEFDA] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex flex-1 flex-col">
        {activeTab === 'discover' && (
          <SwipeDeck
            deck={store.deck}
            matchingPoolCount={store.matchingPoolCount}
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
            onGoToShortlist={() => setActiveTab('shortlist')}
          />
        )}

        {activeTab === 'shortlist' && (
          <ShortlistView
            shortlist={store.state.shortlist}
            surname={store.state.surname}
            partnerList={store.state.partnerList}
            mutualMatchIds={store.mutualMatchIds}
            onToggleSuperLike={store.toggleSuperLike}
            onUpdateNote={store.updateNote}
            onRemove={handleRemoveFromShortlist}
            onImportPartner={store.importPartnerCode}
            onClearPartner={() => {
              store.clearPartnerList();
              showToast('Removed partner comparison list');
            }}
            onGoToDiscover={() => setActiveTab('discover')}
            onNotify={(msg) => showToast(msg)}
          />
        )}

        {activeTab === 'explore' && (
          <ExploreView
            shortlist={store.state.shortlist}
            surname={store.state.surname}
            onToggleShortlist={store.toggleShortlistFromBrowse}
          />
        )}
      </main>

      {/* Mobile Bottom Nav */}
      <MobileNav
        activeTab={activeTab}
        shortlistCount={store.shortlistCount}
        onSelectTab={setActiveTab}
      />

      {/* Filter Drawer */}
      <FilterDrawer
        isOpen={filtersOpen}
        filters={store.state.filters}
        surname={store.state.surname}
        deckRemainingCount={store.deck.length}
        onClose={() => setFiltersOpen(false)}
        onUpdateFilters={store.updateFilters}
        onResetFilters={store.resetFilters}
        onSetSurname={store.setSurname}
      />

      {/* First-visit quick onboarding */}
      {!store.state.hasOnboarded &&
        !auth.loading &&
        !(auth.user && store.syncStatus === 'syncing') &&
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
      {toast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(3.625rem+var(--mobile-nav-pb))] z-50 flex justify-center px-4 md:bottom-6">
          <div
            key={toast.id}
            role="status"
            className={`animate-float-up pointer-events-auto flex items-center gap-2.5 rounded-full px-4 py-2.5 text-xs font-semibold shadow-lg ${
              toast.tone === 'match'
                ? 'bg-[#2E7D5B] text-white'
                : 'bg-[#1F1C19] text-[#FAF7F2] dark:bg-[#F2EAE0] dark:text-[#1A1614]'
            }`}
          >
            {toast.tone === 'match' && <Sparkles className="h-3.5 w-3.5 shrink-0" />}
            <span>{toast.message}</span>
            {toast.undoEntry && (
              <button
                type="button"
                onClick={() => {
                  if (toast.undoEntry) {
                    store.restoreToShortlist(toast.undoEntry);
                    setToast(null);
                  }
                }}
                className={`ml-1 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold cursor-pointer ${
                  toast.tone === 'match'
                    ? 'bg-white/18 text-white hover:bg-white/28'
                    : 'bg-white/18 text-white hover:bg-white/28 dark:bg-[#1A1614]/14 dark:text-[#1A1614] dark:hover:bg-[#1A1614]/22'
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
