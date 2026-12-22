import { Heart, Layers, Search } from 'lucide-react';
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
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface px-3 pt-2 pb-(--mobile-nav-pb) md:hidden"
    >
      <div className="mx-auto grid max-w-sm grid-cols-3 gap-1">
        <button
          type="button"
          onClick={() => onSelectTab('discover')}
          aria-current={activeTab === 'discover' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] transition-colors duration-150 cursor-pointer ${
            activeTab === 'discover' ? 'font-medium text-sage' : 'font-normal text-ink-muted'
          }`}
        >
          <Layers className="h-[19px] w-[19px]" strokeWidth={activeTab === 'discover' ? 2 : 1.65} />
          <span>Discover</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('shortlist')}
          aria-current={activeTab === 'shortlist' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] transition-colors duration-150 cursor-pointer ${
            activeTab === 'shortlist' ? 'font-medium text-sage' : 'font-normal text-ink-muted'
          }`}
        >
          <div className="relative">
            <Heart
              className={`h-[19px] w-[19px] ${activeTab === 'shortlist' ? 'fill-current' : ''}`}
              strokeWidth={activeTab === 'shortlist' ? 2 : 1.65}
            />
            {shortlistCount > 0 && (
              <span
                key={shortlistCount}
                className="animate-badge-pop absolute -top-1.5 -right-3 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-sage-fill px-1 text-[9px] font-semibold text-on-accent tabular-nums"
              >
                {shortlistCount > 99 ? '99+' : shortlistCount}
              </span>
            )}
          </div>
          <span>Shortlist</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('explore')}
          aria-current={activeTab === 'explore' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] transition-colors duration-150 cursor-pointer ${
            activeTab === 'explore' ? 'font-medium text-sage' : 'font-normal text-ink-muted'
          }`}
        >
          <Search className="h-[19px] w-[19px]" strokeWidth={activeTab === 'explore' ? 2 : 1.65} />
          <span>Explore</span>
        </button>
      </div>
    </nav>
  );
}
