import { Compass, Heart, Search, SlidersHorizontal, Sparkles, User } from 'lucide-react';
import type { AccountUser, GenderFilter, SyncStatus } from '../types';
import { BrandMark } from './BrandMark';

export type ActiveTab = 'discover' | 'shortlist' | 'explore';

interface HeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  gender: GenderFilter;
  onSelectGender: (gender: GenderFilter) => void;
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

const GENDER_OPTIONS: { id: GenderFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'girl', label: 'Girl' },
  { id: 'boy', label: 'Boy' },
  { id: 'unisex', label: 'Unisex' },
];

export function Header({
  activeTab,
  onSelectTab,
  gender,
  onSelectGender,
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
  return (
    <header className="sticky top-0 z-30 border-b border-[#EAE2D6]/80 bg-[#FAF7F2]/88 backdrop-blur-md dark:border-[#2E2823]/90 dark:bg-[#161311]/88">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3.5 py-2 sm:px-6 sm:py-3 md:grid md:gap-x-6 md:grid-cols-[minmax(max-content,1fr)_auto_minmax(max-content,1fr)]">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onSelectTab('discover')}
          className="flex items-center gap-2 sm:gap-2.5 text-left transition-opacity hover:opacity-85 md:justify-self-start cursor-pointer"
        >
          <BrandMark className="h-8 w-8 sm:h-9 sm:w-9 rounded-[10px] sm:rounded-xl shadow-sm shadow-[#E06354]/25 dark:shadow-[#E06354]/15" />
          <div className="leading-tight">
            <span className="font-serif text-lg sm:text-xl font-semibold tracking-tight text-[#1F1C19] dark:text-[#F4EFE9]">
              Kindred
            </span>
          </div>
        </button>

        {/* Center Navigation Pills (Desktop) */}
        <nav
          aria-label="Main navigation"
          className="hidden items-center gap-1 rounded-full border border-[#E7DFD3] bg-white/85 p-1 shadow-xs md:flex md:justify-self-center dark:border-[#352E29] dark:bg-[#211D1A]/90"
        >
          <button
            type="button"
            onClick={() => onSelectTab('discover')}
            className={`flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'discover'
                ? 'bg-[#1F1C19] text-[#FAF7F2] shadow-xs dark:bg-[#F2EAE0] dark:text-[#1A1614]'
                : 'text-[#6A6158] hover:text-[#1F1C19] dark:text-[#A99E93] dark:hover:text-[#F4EFE9]'
            }`}
          >
            <Compass className="h-3.5 w-3.5" />
            Discover
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('shortlist')}
            className={`flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'shortlist'
                ? 'bg-[#E06354] text-white shadow-xs'
                : 'text-[#6A6158] hover:text-[#1F1C19] dark:text-[#A99E93] dark:hover:text-[#F4EFE9]'
            }`}
          >
            <Heart
              className={`h-3.5 w-3.5 ${
                activeTab === 'shortlist' ? 'fill-current' : 'text-[#E06354] dark:text-[#ED7365]'
              } ${shortlistPulse ? 'animate-pulse-pop' : ''}`}
            />
            Shortlist
            <span
              className={`ml-0.5 rounded-full px-1.5 py-0.2 text-[11px] font-bold ${
                activeTab === 'shortlist'
                  ? 'bg-white/25 text-white'
                  : 'bg-[#F5EBE6] text-[#B84638] dark:bg-[#E06354]/18 dark:text-[#F48A7D]'
              }`}
            >
              {shortlistCount}
            </span>
            {mutualMatchCount > 0 && (
              <span
                title={`${mutualMatchCount} mutual matches with partner`}
                className="flex items-center gap-0.5 rounded-full bg-[#2E7D5B] px-1.5 py-0.2 text-[10px] font-bold text-white"
              >
                <Sparkles className="h-2.5 w-2.5" />
                {mutualMatchCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('explore')}
            className={`flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'explore'
                ? 'bg-[#1F1C19] text-[#FAF7F2] shadow-xs dark:bg-[#F2EAE0] dark:text-[#1A1614]'
                : 'text-[#6A6158] hover:text-[#1F1C19] dark:text-[#A99E93] dark:hover:text-[#F4EFE9]'
            }`}
          >
            <Search className="h-3.5 w-3.5" />
            Explore All
          </button>
        </nav>

        {/* Right Controls: Gender quick toggle + Filters */}
        <div className="flex items-center gap-2 md:justify-self-end">
          {activeTab === 'discover' && (
            <div
              role="group"
              aria-label="Filter by baby gender"
              className="hidden items-center rounded-full border border-[#E7DFD3] bg-white p-0.5 lg:flex dark:border-[#352E29] dark:bg-[#211D1A]"
            >
              {GENDER_OPTIONS.map((opt) => {
                const active = gender === opt.id;
                const activeTone =
                  opt.id === 'girl'
                    ? 'bg-[#C95D63] text-white'
                    : opt.id === 'boy'
                      ? 'bg-[#3B6E8C] text-white'
                      : opt.id === 'unisex'
                        ? 'bg-[#4A7C59] text-white'
                        : 'bg-[#1F1C19] text-white dark:bg-[#F2EAE0] dark:text-[#1A1614]';
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSelectGender(opt.id)}
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer ${
                      active
                        ? activeTone
                        : 'text-[#6E655D] hover:text-[#1F1C19] dark:text-[#A99E93] dark:hover:text-[#F4EFE9]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Mobile Shortlist pill (quick jump) */}
          <button
            type="button"
            onClick={() => onSelectTab(activeTab === 'shortlist' ? 'discover' : 'shortlist')}
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all md:hidden cursor-pointer ${
              activeTab === 'shortlist'
                ? 'border-[#E06354] bg-[#E06354] text-white'
                : 'border-[#E7DFD3] bg-white text-[#1F1C19] dark:border-[#362F2A] dark:bg-[#211D1A] dark:text-[#F4EFE9]'
            }`}
          >
            <Heart
              className={`h-3.5 w-3.5 ${
                activeTab === 'shortlist'
                  ? 'fill-current'
                  : 'fill-[#E06354] text-[#E06354] dark:fill-[#ED7365] dark:text-[#ED7365]'
              } ${shortlistPulse ? 'animate-pulse-pop' : ''}`}
            />
            <span>{shortlistCount}</span>
          </button>

          {/* Filters button */}
          <button
            type="button"
            onClick={onOpenFilters}
            aria-label="Open culture and name filters"
            className="relative flex items-center gap-1.5 rounded-full border border-[#E4DACE] bg-white px-3 py-1.5 text-xs font-semibold text-[#1F1C19] shadow-2xs transition-all hover:border-[#CBBDAE] hover:bg-[#FCFBF9] cursor-pointer dark:border-[#362F2A] dark:bg-[#211D1A] dark:text-[#F4EFE9] dark:hover:border-[#524840] dark:hover:bg-[#2B2521]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#6E655D] dark:text-[#A99E93]" />
            <span className="hidden sm:inline">Filters</span>
            {activeExtraFilterCount > 0 && (
              <span className="flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[#E06354] px-1 text-[10px] font-bold text-white">
                {activeExtraFilterCount}
              </span>
            )}
          </button>

          {/* Account / Sync button */}
          {(accountsEnabled || user) && (
            <button
              type="button"
              onClick={onOpenAccount}
              aria-label={user ? `Account (${user.displayName})` : 'Sign in to sync across devices'}
              title={user ? `${user.displayName} — Account & Sync` : 'Sign in to sync'}
              className={`relative flex items-center gap-1.5 rounded-full border transition-all cursor-pointer ${
                user
                  ? 'border-[#E4DACE] bg-white p-0.5 pr-0.5 sm:pr-2.5 md:pr-0.5 text-xs font-semibold text-[#1F1C19] shadow-2xs hover:border-[#CBBDAE] dark:border-[#362F2A] dark:bg-[#211D1A] dark:text-[#F4EFE9] dark:hover:border-[#524840]'
                  : 'border-[#E4DACE] bg-white px-2.5 py-1.5 sm:px-3 text-xs font-semibold text-[#1F1C19] shadow-2xs hover:border-[#CBBDAE] hover:bg-[#FCFBF9] dark:border-[#362F2A] dark:bg-[#211D1A] dark:text-[#F4EFE9] dark:hover:border-[#524840] dark:hover:bg-[#2B2521]'
              }`}
            >
              {user ? (
                <>
                  <span className="relative flex h-6.5 w-6.5 items-center justify-center rounded-full bg-[#E06354] text-[10px] font-bold text-[#FAF7F2]">
                    {getInitials(user.displayName)}
                    <span
                      className={`absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-white dark:border-[#211D1A] ${
                        syncStatus === 'syncing'
                          ? 'bg-[#D4942A] animate-pulse'
                          : syncStatus === 'error' || syncStatus === 'offline'
                            ? 'bg-[#C45549]'
                            : 'bg-[#2E7D5B]'
                      }`}
                    />
                  </span>
                  <span className="hidden max-w-20 truncate sm:inline md:hidden">{user.displayName}</span>
                </>
              ) : (
                <>
                  <User className="h-3.5 w-3.5 text-[#6E655D] dark:text-[#A99E93]" />
                  <span className="hidden sm:inline">Sign in</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Compact gender bar when on Discover (below lg) */}
      {activeTab === 'discover' && (
        <div className="flex items-center justify-center border-t border-[#EFE8DC] bg-[#FAF7F2]/95 px-3.5 py-1.5 sm:px-4 sm:py-2 lg:hidden dark:border-[#2C2621] dark:bg-[#161311]/95">
          <div
            role="group"
            aria-label="Filter by baby gender"
            className="grid w-full max-w-xs grid-cols-4 rounded-full border border-[#E7DFD3] bg-white p-0.5 dark:border-[#352E29] dark:bg-[#211D1A]"
          >
            {GENDER_OPTIONS.map((opt) => {
              const active = gender === opt.id;
              const activeTone =
                opt.id === 'girl'
                  ? 'bg-[#C95D63] text-white'
                  : opt.id === 'boy'
                    ? 'bg-[#3B6E8C] text-white'
                    : opt.id === 'unisex'
                      ? 'bg-[#4A7C59] text-white'
                      : 'bg-[#1F1C19] text-white dark:bg-[#F2EAE0] dark:text-[#1A1614]';
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectGender(opt.id)}
                  className={`rounded-full py-0.5 sm:py-1 text-[11px] sm:text-xs font-semibold transition-all cursor-pointer ${
                    active ? activeTone : 'text-[#6E655D] dark:text-[#A99E93]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </header>
  );
}
