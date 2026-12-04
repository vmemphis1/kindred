import { useCallback, useEffect, useState } from 'react';
import { Heart, RotateCcw, SlidersHorizontal, Sparkles, Star, X } from 'lucide-react';
import type { BabyName } from '../types';
import { SwipeCard, type SwipeDirection } from './SwipeCard';

interface SwipeDeckProps {
  deck: BabyName[];
  matchingPoolCount: number;
  surname: string;
  canUndo: boolean;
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
  { tx: '-58px', ty: '-54px', color: '#E06354' },
  { tx: '58px', ty: '-48px', color: '#D4942A' },
  { tx: '-42px', ty: '42px', color: '#2E7D5B' },
  { tx: '48px', ty: '36px', color: '#D4942A' },
  { tx: '0px', ty: '-72px', color: '#E06354' },
  { tx: '-74px', ty: '-6px', color: '#D4942A' },
  { tx: '72px', ty: '-8px', color: '#2E7D5B' },
];

export function SwipeDeck({
  deck,
  matchingPoolCount,
  surname,
  canUndo,
  passedCount,
  hasExtraFilters,
  onSwipe,
  onUndo,
  onOpenFilters,
  onResetFilters,
  onResetPassed,
  onGoToShortlist,
}: SwipeDeckProps) {
  const [dragProgress, setDragProgress] = useState(0);
  const [programmaticExit, setProgrammaticExit] = useState<{
    cardId: string;
    direction: SwipeDirection;
  } | null>(null);
  const [sparkleKey, setSparkleKey] = useState(0);
  const [swipesThisSession, setSwipesThisSession] = useState(0);

  const topCard = deck[0];
  const visibleCards = deck.slice(0, 3);

  const handleTrigger = useCallback(
    (direction: SwipeDirection) => {
      if (!topCard) return;
      if (programmaticExit && programmaticExit.cardId === topCard.id) return;
      setProgrammaticExit({ cardId: topCard.id, direction });
    },
    [topCard, programmaticExit],
  );

  const handleCardComplete = useCallback(
    (item: BabyName, direction: SwipeDirection) => {
      setDragProgress(0);
      setProgrammaticExit(null);
      setSwipesThisSession((n) => n + 1);

      const decision = direction === 'right' ? 'like' : direction === 'up' ? 'super' : 'pass';
      if (decision === 'super') {
        setSparkleKey((k) => k + 1);
      }
      onSwipe(item, decision);
    },
    [onSwipe],
  );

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
      } else if ((e.key === 'z' || e.key === 'Z' || e.key === 'Backspace') && canUndo) {
        e.preventDefault();
        onUndo();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTrigger, canUndo, onUndo]);

  if (deck.length === 0) {
    return (
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-5 py-12 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-[#F5ECE4] text-[#D95D4E]">
          <Sparkles className="h-7 w-7" />
        </div>
        <h2 className="mt-5 font-serif text-2xl font-semibold text-[#1F1C19]">
          {matchingPoolCount === 0
            ? 'No names match these filters'
            : 'You’ve seen every name in this stack!'}
        </h2>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-[#6E655D]">
          {matchingPoolCount === 0
            ? 'Try broadening your selected cultural regions, vibes, or starting letter to discover more names.'
            : 'Take a look at your saved shortlist, adjust filters to explore more cultures, or bring back passed names for a second look.'}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onGoToShortlist}
            className="inline-flex items-center gap-2 rounded-2xl bg-[#E06354] px-5 py-3 text-sm font-semibold text-white shadow-md shadow-[#E06354]/20 transition-all hover:bg-[#CC5345] cursor-pointer"
          >
            <Heart className="h-4 w-4 fill-current" />
            View Shortlist
          </button>

          {hasExtraFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-2 rounded-2xl border border-[#DFD5C7] bg-white px-4 py-3 text-sm font-semibold text-[#1F1C19] transition-all hover:bg-[#FAF7F2] cursor-pointer"
            >
              <SlidersHorizontal className="h-4 w-4" />
              Clear Filters
            </button>
          )}

          {passedCount > 0 && (
            <button
              type="button"
              onClick={onResetPassed}
              className="inline-flex items-center gap-2 rounded-2xl border border-[#DFD5C7] bg-white px-4 py-3 text-sm font-semibold text-[#1F1C19] transition-all hover:bg-[#FAF7F2] cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              Re-swipe Passed ({passedCount})
            </button>
          )}

          {!hasExtraFilters && matchingPoolCount === 0 && (
            <button
              type="button"
              onClick={onOpenFilters}
              className="inline-flex items-center gap-2 rounded-2xl border border-[#DFD5C7] bg-white px-4 py-3 text-sm font-semibold text-[#1F1C19] cursor-pointer"
            >
              Open Filters
            </button>
          )}
        </div>
      </div>
    );
  }

  const seenInPool = Math.max(0, matchingPoolCount - deck.length);

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-4 pt-3 pb-24 sm:pt-5 sm:pb-10">
      {/* Subtle Counter Pill */}
      <div className="mb-3 flex items-center gap-2 text-xs font-medium text-[#8C8177]">
        <span>
          <strong className="font-semibold text-[#4E463F]">{deck.length.toLocaleString()}</strong> names to explore
        </span>
        {seenInPool > 0 && (
          <>
            <span className="opacity-40">·</span>
            <span>{seenInPool.toLocaleString()} swiped</span>
          </>
        )}
      </div>

      {/* Card Stack Container */}
      <div className="relative h-[440px] w-full max-w-[380px] sm:h-[480px]">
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
                    backgroundColor: vec.color,
                  } as React.CSSProperties
                }
                className="sparkle-particle absolute h-2.5 w-2.5 rounded-full"
              />
            ))}
          </div>
        )}

        {/* Render back-to-front so top card sits on top */}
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
              dragProgressOfTop={dragProgress}
              programmaticExit={
                isTop && programmaticExit?.cardId === card.id
                  ? programmaticExit.direction
                  : null
              }
              onDragProgressChange={isTop ? setDragProgress : undefined}
              onSwipeComplete={
                isTop ? (dir) => handleCardComplete(card, dir) : undefined
              }
              showGestureHint={swipesThisSession < 3}
            />
          );
        })}
      </div>

      {/* Tactile Action Controls */}
      <div className="mt-7 flex items-center justify-center gap-3.5 sm:gap-5">
        {/* Undo */}
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          aria-label="Undo last swipe"
          title="Undo (Z)"
          className="flex h-12 w-12 items-center justify-center rounded-full border border-[#E6DDD0] bg-white text-[#7A6F64] shadow-sm transition-all hover:scale-105 hover:border-[#CFC2B2] hover:text-[#1F1C19] active:scale-95 disabled:opacity-35 disabled:hover:scale-100 cursor-pointer disabled:cursor-not-allowed"
        >
          <RotateCcw className="h-4.5 w-4.5" />
        </button>

        {/* Pass */}
        <button
          type="button"
          onClick={() => handleTrigger('left')}
          aria-label="Pass on this name"
          title="Pass (Left Arrow)"
          className="flex h-15 w-15 items-center justify-center rounded-full border border-[#EED9D6] bg-white text-[#C45549] shadow-md shadow-[#1F1C19]/6 transition-all hover:scale-108 hover:bg-[#FDF3F2] active:scale-95 cursor-pointer"
        >
          <X className="h-7 w-7 stroke-[2.5]" />
        </button>

        {/* Super-Like / Top Pick */}
        <button
          type="button"
          onClick={() => handleTrigger('up')}
          aria-label="Mark as Top Pick"
          title="Top Pick (Up Arrow)"
          className="flex h-13 w-13 items-center justify-center rounded-full border border-[#F0E1C0] bg-white text-[#D4942A] shadow-sm transition-all hover:scale-108 hover:bg-[#FEF9EE] active:scale-95 cursor-pointer"
        >
          <Star className="h-5.5 w-5.5 fill-current" />
        </button>

        {/* Shortlist / Like */}
        <button
          type="button"
          onClick={() => handleTrigger('right')}
          aria-label="Shortlist this name"
          title="Shortlist (Right Arrow)"
          className="flex h-15 w-15 items-center justify-center rounded-full bg-[#E06354] text-white shadow-lg shadow-[#E06354]/30 transition-all hover:scale-108 hover:bg-[#CF5546] active:scale-95 cursor-pointer"
        >
          <Heart className="h-7 w-7 fill-current" />
        </button>
      </div>

      {/* Desktop Keyboard Hints */}
      <p className="mt-4 hidden text-[11px] text-[#9E9388] sm:block">
        Keyboard: <kbd className="rounded border border-[#E2D9CC] bg-white px-1.5 py-0.5 font-sans text-[10px]">←</kbd> Pass ·{' '}
        <kbd className="rounded border border-[#E2D9CC] bg-white px-1.5 py-0.5 font-sans text-[10px]">↑</kbd> Top Pick ·{' '}
        <kbd className="rounded border border-[#E2D9CC] bg-white px-1.5 py-0.5 font-sans text-[10px]">→</kbd> Shortlist ·{' '}
        <kbd className="rounded border border-[#E2D9CC] bg-white px-1.5 py-0.5 font-sans text-[10px]">Z</kbd> Undo
      </p>
    </div>
  );
}
