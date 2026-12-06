import { Compass, Heart, Search } from 'lucide-react';
import type { ActiveTab } from './Header';

interface MobileNavProps {
  activeTab: ActiveTab;
  shortlistCount: number;
  onSelectTab: (tab: ActiveTab) => void;
}

export function MobileNav({ activeTab, shortlistCount, onSelectTab }: MobileNavProps) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E8DFD2] bg-[#FAF7F2]/95 px-3 pt-1.5 pb-(--mobile-nav-pb) backdrop-blur-md md:hidden dark:border-[#2E2823] dark:bg-[#161311]/95"
    >
      <div className="mx-auto grid max-w-sm grid-cols-3 gap-1">
        <button
          type="button"
          onClick={() => onSelectTab('discover')}
          className={`flex flex-col items-center gap-0.5 rounded-2xl py-1 text-[10px] font-semibold transition-colors cursor-pointer ${
            activeTab === 'discover'
              ? 'text-[#E06354] dark:text-[#F07C6E]'
              : 'text-[#7C7166] dark:text-[#9A8F84]'
          }`}
        >
          <Compass className="h-4.5 w-4.5" />
          <span>Discover</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('shortlist')}
          className={`relative flex flex-col items-center gap-0.5 rounded-2xl py-1 text-[10px] font-semibold transition-colors cursor-pointer ${
            activeTab === 'shortlist'
              ? 'text-[#E06354] dark:text-[#F07C6E]'
              : 'text-[#7C7166] dark:text-[#9A8F84]'
          }`}
        >
          <div className="relative">
            <Heart className={`h-4.5 w-4.5 ${activeTab === 'shortlist' ? 'fill-current' : ''}`} />
            {shortlistCount > 0 && (
              <span className="absolute -top-1 -right-2.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[#E06354] px-1 text-[9px] font-bold text-white">
                {shortlistCount > 99 ? '99+' : shortlistCount}
              </span>
            )}
          </div>
          <span>Shortlist</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('explore')}
          className={`flex flex-col items-center gap-0.5 rounded-2xl py-1 text-[10px] font-semibold transition-colors cursor-pointer ${
            activeTab === 'explore'
              ? 'text-[#E06354] dark:text-[#F07C6E]'
              : 'text-[#7C7166] dark:text-[#9A8F84]'
          }`}
        >
          <Search className="h-4.5 w-4.5" />
          <span>Explore</span>
        </button>
      </div>
    </nav>
  );
}
