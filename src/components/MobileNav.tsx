import { Compass, Heart, Search } from 'lucide-react';
import { useSlidingIndicator } from '../hooks/useSlidingIndicator';
import type { ActiveTab } from './Header';

interface MobileNavProps {
  activeTab: ActiveTab;
  shortlistCount: number;
  onSelectTab: (tab: ActiveTab) => void;
}

export function MobileNav({ activeTab, shortlistCount, onSelectTab }: MobileNavProps) {
  const slider = useSlidingIndicator<HTMLDivElement>(activeTab);

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E8DFD2] bg-[#FAF7F2]/95 px-3 pt-1.5 pb-(--mobile-nav-pb) backdrop-blur-md md:hidden dark:border-[#2E2823] dark:bg-[#161311]/95"
    >
      <div
        ref={slider.containerRef}
        className="relative mx-auto grid max-w-sm grid-cols-3 gap-1 overflow-hidden"
      >
        <span
          aria-hidden="true"
          style={slider.indicatorStyle}
          className={`pointer-events-none absolute top-0 left-0 z-0 rounded-2xl bg-[#E06354]/12 dark:bg-[#F07C6E]/16 ${
            slider.animated ? 'sliding-pill' : ''
          }`}
        />

        <button
          ref={slider.setItemRef('discover')}
          type="button"
          onClick={() => onSelectTab('discover')}
          aria-label="Discover"
          aria-current={activeTab === 'discover' ? 'page' : undefined}
          className={`relative z-10 flex h-11 items-center justify-center rounded-2xl transition-colors duration-300 active:scale-95 cursor-pointer ${
            activeTab === 'discover'
              ? 'text-[#E06354] dark:text-[#F07C6E]'
              : 'text-[#7C7166] dark:text-[#9A8F84]'
          }`}
        >
          <Compass
            className={`h-5.5 w-5.5 transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
              activeTab === 'discover' ? '-rotate-12 scale-110' : ''
            }`}
          />
        </button>

        <button
          ref={slider.setItemRef('shortlist')}
          type="button"
          onClick={() => onSelectTab('shortlist')}
          aria-label="Shortlist"
          aria-current={activeTab === 'shortlist' ? 'page' : undefined}
          className={`relative z-10 flex h-11 items-center justify-center rounded-2xl transition-colors duration-300 active:scale-95 cursor-pointer ${
            activeTab === 'shortlist'
              ? 'text-[#E06354] dark:text-[#F07C6E]'
              : 'text-[#7C7166] dark:text-[#9A8F84]'
          }`}
        >
          <div className="relative">
            <Heart
              className={`h-5.5 w-5.5 transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
                activeTab === 'shortlist' ? 'fill-current scale-110' : ''
              }`}
            />
            {shortlistCount > 0 && (
              <span
                key={shortlistCount}
                className="animate-badge-pop absolute -top-1 -right-2.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[#E06354] px-1 text-[9px] font-bold text-white"
              >
                {shortlistCount > 99 ? '99+' : shortlistCount}
              </span>
            )}
          </div>
        </button>

        <button
          ref={slider.setItemRef('explore')}
          type="button"
          onClick={() => onSelectTab('explore')}
          aria-label="Explore"
          aria-current={activeTab === 'explore' ? 'page' : undefined}
          className={`relative z-10 flex h-11 items-center justify-center rounded-2xl transition-colors duration-300 active:scale-95 cursor-pointer ${
            activeTab === 'explore'
              ? 'text-[#E06354] dark:text-[#F07C6E]'
              : 'text-[#7C7166] dark:text-[#9A8F84]'
          }`}
        >
          <Search
            className={`h-5.5 w-5.5 transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
              activeTab === 'explore' ? 'scale-110' : ''
            }`}
          />
        </button>
      </div>
    </nav>
  );
}
