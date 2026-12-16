import { useCallback, useEffect, useMemo, useState } from 'react';
import { Heart, RotateCcw, SlidersHorizontal, Sparkles, Star, X } from 'lucide-react';
import { pronounce } from '../hooks/usePronunciation';
import { useSwipeController, type SwipeDirection } from '../hooks/useSwipeController';
import type { BabyName, SwipeAction } from '../types';
import { SwipeCard } from './SwipeCard';

interface SwipeDeckProps {
  deck: BabyName[];
  matchingPoolCount: number;
  surname: string;
  canUndo: boolean;
  lastSwipe?: SwipeAction;
  passedCount: number;
  hasExtraFilters: boolean;
  onSwipe: (item: BabyName, decision: 'like' | 'pass' | 'super') => void;
  onUndo: () => void;
  onOpenFilters: () => void;
  onResetFilters: () => void;
  onResetPassed: () => void;
  onGoToShortlist: () => void;
}

const SPARKLE_VECTORS = [
  { tx: '-58px', ty: '-54px', colorClass: 'bg-[#E06354] dark:bg-[#F07C6E]' },
  { tx: '58px', ty: '-48px', colorClass: 'bg-[#D4942A] dark:bg-[#F2BE5C]' },
  { tx: '-42px', ty: '42px', colorClass: 'bg-[#2E7D5B] dark:bg-[#57C995]' },
  { tx: '48px', ty: '36px', colorClass: 'bg-[#D4942A] dark:bg-[#F2BE5C]' },
  { tx: '0px', ty: '-72px', colorClass: 'bg-[#E06354] dark:bg-[#F07C6E]' },
  { tx: '-74px', ty: '-6px', colorClass: 'bg-[#D4942A] dark:bg-[#F2BE5C]' },
  { tx: '72px', ty: '-8px', colorClass: 'bg-[#2E7D5B] dark:bg-[#57C995]' },
];

const DIRECTION_BY_DECISION: Record<SwipeAction['decision'], SwipeDirection> = {
  like: 'right',
  pass: 'left',
  super: 'up',
};

export function SwipeDeck({
  deck,
  matchingPoolCount,
  surname,
  canUndo,
  lastSwipe,
  passedCount,
  hasExtraFilters,
  onSwipe,
  onUndo,
  onOpenFilters,
  onResetFilters,
  onResetPassed,
  onGoToShortlist,
}: SwipeDeckProps) {
  const [sparkleKey, setSparkleKey] = useState(0);

  const topCard = deck[0];
  // Only 2 full-bleed sheets (active + emerging next) to halve full-screen GPU texture memory
  const visibleCards = useMemo(() => deck.slice(0, 2), [deck]);

  const handleCardComplete = useCallback(
    (item: BabyName, direction: SwipeDirection) => {
      const decision = direction === 'right' ? 'like' : direction === 'up' ? 'super' : 'pass';
      if (decision === 'super') {
        setSparkleKey((k) => k + 1);
      }
      onSwipe(item, decision);
    },
    [onSwipe],
  );

  const {
    exitingCardId,
    registerCard,
    setActionButtonRef,
    triggerSwipe,
    rewindExit,
    queueUndoReturn,
    topCardPointerHandlers,
  } = useSwipeController({
    visibleCards,
    canUndo,
    onSwipeComplete: handleCardComplete,
  });

  const undoAvailable = canUndo || exitingCardId !== null;

  const handleTrigger = useCallback(
    (direction: SwipeDirection) => {
      if (!topCard) return;
      triggerSwipe(direction);
    },
    [topCard, triggerSwipe],
  );

  const handleUndo = useCallback(() => {
    if (rewindExit()) return;
    if (!lastSwipe) return;
    queueUndoReturn(lastSwipe.id, DIRECTION_BY_DECISION[lastSwipe.decision]);
    onUndo();
  }, [rewindExit, lastSwipe, queueUndoReturn, onUndo]);

  // Keyboard shortcuts for fast, joyful desktop swiping
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleTrigger('right');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleTrigger('left');
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        handleTrigger('up');
      } else if ((e.key === 'z' || e.key === 'Z' || e.key === 'Backspace') && undoAvailable) {
        e.preventDefault();
        handleUndo();
      } else if (
        (e.key === 'p' || e.key === 'P') &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.repeat &&
        topCard
      ) {
        e.preventDefault();
        pronounce(topCard);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTrigger, undoAvailable, handleUndo, topCard]);

  if (deck.length === 0) {
    return (
      <div className="animate-modal-in mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-5 py-12 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-[#F5ECE4] text-[#D95D4E] dark:bg-[#E06354]/16 dark:text-[#F07C6E]">
          <Sparkles className="h-7 w-7" />
        </div>
        <h2 className="mt-5 font-serif text-2xl font-semibold text-[#1F1C19] dark:text-[#F4EFE9]">
          {matchingPoolCount === 0
            ? 'No names match these filters'
            : 'You’ve seen every name in this stack!'}
        </h2>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-[#6E655D] dark:text-[#A99E93]">
          {matchingPoolCount === 0
            ? 'Try broadening your selected cultural regions or starting letter to discover more names.'
            : 'Take a look at your saved shortlist, adjust filters to explore more cultures, or bring back passed names for a second look.'}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onGoToShortlist}
            className="inline-flex items-center gap-2 rounded-2xl bg-[#E06354] px-5 py-3 text-sm font-semibold text-white shadow-md shadow-[#E06354]/20 transition-all hover:bg-[#CC5345] dark:shadow-[#E06354]/15 dark:hover:bg-[#E87263] cursor-pointer"
          >
            <Heart className="h-4 w-4 fill-current" />
            View Shortlist
          </button>

          {hasExtraFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-2 rounded-2xl border border-[#DFD5C7] bg-white px-4 py-3 text-sm font-semibold text-[#1F1C19] transition-all hover:bg-[#FAF7F2] dark:border-[#362F2A] dark:bg-[#211D1A] dark:text-[#F4EFE9] dark:hover:border-[#524840] dark:hover:bg-[#2B2521] cursor-pointer"
            >
              <SlidersHorizontal className="h-4 w-4" />
              Clear Filters
            </button>
          )}

          {passedCount > 0 && (
            <button
              type="button"
              onClick={onResetPassed}
              className="inline-flex items-center gap-2 rounded-2xl border border-[#DFD5C7] bg-white px-4 py-3 text-sm font-semibold text-[#1F1C19] transition-all hover:bg-[#FAF7F2] dark:border-[#362F2A] dark:bg-[#211D1A] dark:text-[#F4EFE9] dark:hover:border-[#524840] dark:hover:bg-[#2B2521] cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              Re-swipe Passed ({passedCount})
            </button>
          )}

          {!hasExtraFilters && matchingPoolCount === 0 && (
            <button
              type="button"
              onClick={onOpenFilters}
              className="inline-flex items-center gap-2 rounded-2xl border border-[#DFD5C7] bg-white px-4 py-3 text-sm font-semibold text-[#1F1C19] transition-all hover:bg-[#FAF7F2] dark:border-[#362F2A] dark:bg-[#211D1A] dark:text-[#F4EFE9] dark:hover:border-[#524840] dark:hover:bg-[#2B2521] cursor-pointer"
            >
              Open Filters
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-1 flex-col pb-[calc(3.2rem+var(--mobile-nav-pb))] md:pb-0">
      {/* Full-Bleed Edge-to-Edge Profile Stage — paint-contained for high FPS */}
      <div className="swipe-stage relative isolate flex-1 w-full overflow-hidden min-h-[400px]">
        {/* Sparkle celebration on Super-Like / Top Pick */}
        {sparkleKey > 0 && (
          <div
            key={sparkleKey}
            className="pointer-events-none absolute top-1/2 left-1/2 z-50"
          >
            {SPARKLE_VECTORS.map((vec, i) => (
              <span
                key={i}
                style={
                  {
                    '--tx': vec.tx,
                    '--ty': vec.ty,
                  } as React.CSSProperties
                }
                className={`sparkle-particle absolute h-2.5 w-2.5 rounded-full ${vec.colorClass}`}
              />
            ))}
          </div>
        )}

        {/* Render back-to-front so active full-bleed profile sits on top */}
        {[...visibleCards].reverse().map((card, reversedIdx) => {
          const stackIndex = visibleCards.length - 1 - reversedIdx;
          const isTop = stackIndex === 0;
          return (
            <SwipeCard
              key={card.id}
              item={card}
              surname={surname}
              isTop={isTop}
              stackIndex={stackIndex}
              registerCard={registerCard}
              pointerHandlers={isTop ? topCardPointerHandlers : undefined}
            />
          );
        })}

        {/* Floating Action Dock — Tinder/Bumble-style controls floating over the full-bleed canvas */}
        <div className="pointer-events-none absolute inset-x-0 bottom-5 z-40 flex flex-col items-center gap-3 px-6 sm:bottom-7 md:bottom-7">
          <div className="flex items-center justify-center gap-3.5 sm:gap-5">
            {/* Undo */}
            <div ref={setActionButtonRef('undo')} className="will-change-transform">
              <button
                type="button"
                onClick={handleUndo}
                disabled={!undoAvailable}
                aria-label="Undo last swipe"
                title="Undo (Z)"
                className="pointer-events-auto flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full border border-[#1F1C19]/10 bg-white/92 text-[#756A5F] shadow-md shadow-[#1F1C19]/8 transition-all duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:scale-108 hover:bg-white hover:text-[#1F1C19] active:scale-92 disabled:opacity-35 disabled:hover:scale-100 cursor-pointer disabled:cursor-not-allowed dark:border-white/10 dark:bg-[#26211D]/95 dark:text-[#B5AA9F] dark:shadow-black/45 dark:hover:bg-[#312A25] dark:hover:text-[#F4EFE9]"
              >
                <RotateCcw className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
              </button>
            </div>

            {/* Pass */}
            <div ref={setActionButtonRef('left')} className="will-change-transform">
              <button
                type="button"
                onClick={() => handleTrigger('left')}
                aria-label="Pass on this name"
                title="Pass (Left Arrow)"
                className="pointer-events-auto flex h-15 w-15 sm:h-16 sm:w-16 items-center justify-center rounded-full border border-[#C45549]/18 bg-white text-[#C45549] shadow-lg shadow-[#1F1C19]/10 transition-all duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:scale-110 hover:bg-[#FFF6F5] active:scale-92 cursor-pointer dark:border-[#EA7B6E]/28 dark:bg-[#26211D] dark:text-[#EA7B6E] dark:shadow-black/50 dark:hover:bg-[#352220]"
              >
                <X className="h-6.5 w-6.5 sm:h-7 sm:w-7 stroke-[2.6]" />
              </button>
            </div>

            {/* Super-Like / Top Pick */}
            <div ref={setActionButtonRef('up')} className="will-change-transform">
              <button
                type="button"
                onClick={() => handleTrigger('up')}
                aria-label="Mark as Top Pick"
                title="Top Pick (Up Arrow)"
                className="pointer-events-auto flex h-12 w-12 sm:h-13 sm:w-13 items-center justify-center rounded-full border border-[#D4942A]/24 bg-white text-[#D4942A] shadow-md shadow-[#1F1C19]/8 transition-all duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:scale-110 hover:bg-[#FFFBF2] active:scale-92 cursor-pointer dark:border-[#EBB34B]/30 dark:bg-[#26211D] dark:text-[#EBB34B] dark:shadow-black/45 dark:hover:bg-[#342B1D]"
              >
                <Star className="h-5 w-5 sm:h-5.5 sm:w-5.5 fill-current" />
              </button>
            </div>

            {/* Shortlist / Like */}
            <div ref={setActionButtonRef('right')} className="will-change-transform">
              <button
                type="button"
                onClick={() => handleTrigger('right')}
                aria-label="Shortlist this name"
                title="Shortlist (Right Arrow)"
                className="pointer-events-auto flex h-15 w-15 sm:h-16 sm:w-16 items-center justify-center rounded-full bg-[#E06354] text-white shadow-lg shadow-[#E06354]/35 transition-all duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:scale-110 hover:bg-[#CF5546] active:scale-92 cursor-pointer dark:shadow-[#E06354]/28 dark:hover:bg-[#E87263]"
              >
                <Heart className="h-6.5 w-6.5 sm:h-7 sm:w-7 fill-current" />
              </button>
            </div>
          </div>

          {/* Quiet desktop shortcut legend */}
          <p className="hidden items-center gap-2 text-[11px] font-medium tracking-wide text-[#85796D]/75 md:flex dark:text-[#9A8E82]/65">
            <span>← Pass</span>
            <span aria-hidden="true" className="opacity-45">
              ·
            </span>
            <span>↑ Top Pick</span>
            <span aria-hidden="true" className="opacity-45">
              ·
            </span>
            <span>→ Shortlist</span>
            <span aria-hidden="true" className="opacity-45">
              ·
            </span>
            <span>P Hear</span>
            <span aria-hidden="true" className="opacity-45">
              ·
            </span>
            <span>Z Undo</span>
          </p>
        </div>
      </div>
    </div>
  );
}
