import { SlidersHorizontal, User } from 'lucide-react';
import { useSlidingIndicator } from '../hooks/useSlidingIndicator';
import type { AccountUser, SyncStatus } from '../types';
import { BrandMark } from './BrandMark';

export type ActiveTab = 'discover' | 'shortlist' | 'explore';

interface HeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  shortlistCount: number;
  mutualMatchCount: number;
  activeExtraFilterCount: number;
  onOpenFilters: () => void;
  shortlistPulse: boolean;
  user: AccountUser | null;
  accountsEnabled: boolean;
  syncStatus: SyncStatus;
  onOpenAccount: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'K';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function Header({
  activeTab,
  onSelectTab,
  shortlistCount,
  mutualMatchCount,
  activeExtraFilterCount,
  onOpenFilters,
  shortlistPulse,
  user,
  accountsEnabled,
  syncStatus,
  onOpenAccount,
}: HeaderProps) {
  const navSlider = useSlidingIndicator<HTMLElement>(activeTab, [
    shortlistCount,
    mutualMatchCount,
  ]);

  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-canvas">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 px-4 sm:px-6 md:grid md:h-15 md:grid-cols-[minmax(max-content,1fr)_auto_minmax(max-content,1fr)] md:gap-x-6">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onSelectTab('discover')}
          className="flex items-center gap-2 text-left transition-opacity duration-150 hover:opacity-80 active:opacity-65 md:justify-self-start cursor-pointer"
        >
          <BrandMark className="h-5 w-5 sm:h-5.5 sm:w-5.5 text-rose" />
          <span className="font-serif text-xl sm:text-[22px] font-medium tracking-[-0.02em] text-ink">
            Kindred
          </span>
        </button>

        {/* Center Navigation Tabs (Desktop) — unboxed with sliding underline */}
        <nav
          ref={navSlider.containerRef}
          aria-label="Main navigation"
          className="relative hidden h-full items-center gap-7 md:flex md:justify-self-center"
        >
          <span
            aria-hidden="true"
            style={{
              ...navSlider.indicatorStyle,
              top: 'auto',
              bottom: '0px',
              height: '2px',
            }}
            className={`pointer-events-none absolute left-0 z-0 rounded-full bg-sage ${
              navSlider.animated ? 'sliding-pill' : ''
            }`}
          />

          <button
            ref={navSlider.setItemRef('discover')}
            type="button"
            onClick={() => onSelectTab('discover')}
            aria-current={activeTab === 'discover' ? 'page' : undefined}
            className={`relative z-10 inline-flex h-full items-center px-1 text-[13px] transition-colors duration-200 cursor-pointer ${
              activeTab === 'discover'
                ? 'font-semibold text-ink'
                : 'font-medium text-ink-secondary hover:text-ink'
            }`}
          >
            Discover
          </button>

          <button
            ref={navSlider.setItemRef('shortlist')}
            type="button"
            onClick={() => onSelectTab('shortlist')}
            aria-current={activeTab === 'shortlist' ? 'page' : undefined}
            className={`relative z-10 inline-flex h-full items-center gap-1.5 px-1 text-[13px] transition-colors duration-200 cursor-pointer ${
              activeTab === 'shortlist'
                ? 'font-semibold text-ink'
                : 'font-medium text-ink-secondary hover:text-ink'
            }`}
          >
            <span className={shortlistPulse ? 'animate-pulse-pop inline-block' : ''}>Shortlist</span>
            {shortlistCount > 0 && (
              <span className="tabular-nums text-[11px] font-medium text-ink-muted">
                {shortlistCount}
              </span>
            )}
            {mutualMatchCount > 0 && (
              <span
                title={`${mutualMatchCount} mutual matches with partner`}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-sage tabular-nums"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-sage" />
                {mutualMatchCount}
              </span>
            )}
          </button>

          <button
            ref={navSlider.setItemRef('explore')}
            type="button"
            onClick={() => onSelectTab('explore')}
            aria-current={activeTab === 'explore' ? 'page' : undefined}
            className={`relative z-10 inline-flex h-full items-center px-1 text-[13px] transition-colors duration-200 cursor-pointer ${
              activeTab === 'explore'
                ? 'font-semibold text-ink'
                : 'font-medium text-ink-secondary hover:text-ink'
            }`}
          >
            Explore
          </button>
        </nav>

        {/* Right Controls: Filters & optional Account */}
        <div className="flex items-center gap-2 md:justify-self-end">
          <button
            type="button"
            onClick={onOpenFilters}
            aria-label="Open culture and name filters"
            className="relative inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink-secondary transition-[border-color,color,transform] duration-150 hover:border-line-strong hover:text-ink active:scale-[0.97] cursor-pointer"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.85} />
            <span className="hidden sm:inline">Filters</span>
            {activeExtraFilterCount > 0 && (
              <span
                key={activeExtraFilterCount}
                className="animate-badge-pop flex h-4 min-w-4 items-center justify-center rounded-full bg-sage-fill px-1 text-[10px] font-semibold text-on-accent tabular-nums"
              >
                {activeExtraFilterCount}
              </span>
            )}
          </button>

          {(accountsEnabled || user) && (
            <button
              type="button"
              onClick={onOpenAccount}
              aria-label={user ? `Account (${user.displayName})` : 'Sign in to sync across devices'}
              title={user ? `${user.displayName} — Account & Sync` : 'Sign in to sync'}
              className={`relative inline-flex items-center gap-1.5 rounded-full border border-line bg-surface text-xs font-medium text-ink-secondary transition-[border-color,color,transform] duration-150 hover:border-line-strong hover:text-ink active:scale-[0.97] cursor-pointer ${
                user ? 'p-0.5 pr-0.5 sm:pr-2.5 md:pr-0.5' : 'px-2.5 py-1.5 sm:px-3'
              }`}
            >
              {user ? (
                <>
                  <span className="relative flex h-6.5 w-6.5 items-center justify-center rounded-full bg-sage-fill text-[10px] font-semibold text-on-accent">
                    {getInitials(user.displayName)}
                    <span
                      className={`absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-surface ${
                        syncStatus === 'syncing'
                          ? 'bg-brass animate-pulse'
                          : syncStatus === 'error' || syncStatus === 'offline'
                            ? 'bg-rose'
                            : 'bg-sage'
                      }`}
                    />
                  </span>
                  <span className="hidden max-w-20 truncate sm:inline md:hidden">{user.displayName}</span>
                </>
              ) : (
                <>
                  <User className="h-3.5 w-3.5" strokeWidth={1.85} />
                  <span className="hidden sm:inline">Sign in</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
