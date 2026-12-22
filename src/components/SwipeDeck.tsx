import { useCallback, useEffect, useMemo, useState } from 'react';
import { Heart, RotateCcw, SlidersHorizontal, Sparkles, Star, X } from 'lucide-react';
import { pronounce } from '../hooks/usePronunciation';
import { useSlidingIndicator } from '../hooks/useSlidingIndicator';
import { useSwipeController, type SwipeDirection } from '../hooks/useSwipeController';
import type { BabyName, GenderFilter, SwipeAction } from '../types';
import { SwipeCard } from './SwipeCard';

interface SwipeDeckProps {
  deck: BabyName[];
  matchingPoolCount: number;
  gender: GenderFilter;
  onSelectGender: (gender: GenderFilter) => void;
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

const GENDER_OPTIONS: { id: GenderFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'girl', label: 'Girl' },
  { id: 'boy', label: 'Boy' },
  { id: 'unisex', label: 'Unisex' },
];

const SPARKLE_VECTORS = [
  { tx: '-56px', ty: '-52px', colorClass: 'bg-sage' },
  { tx: '56px', ty: '-46px', colorClass: 'bg-brass' },
  { tx: '-40px', ty: '40px', colorClass: 'bg-rose' },
  { tx: '46px', ty: '34px', colorClass: 'bg-brass' },
  { tx: '0px', ty: '-68px', colorClass: 'bg-sage' },
  { tx: '-70px', ty: '-6px', colorClass: 'bg-brass' },
  { tx: '68px', ty: '-8px', colorClass: 'bg-rose' },
];

const DIRECTION_BY_DECISION: Record<SwipeAction['decision'], SwipeDirection> = {
  like: 'right',
  pass: 'left',
  super: 'up',
};

export function SwipeDeck({
  deck,
  matchingPoolCount,
  gender,
  onSelectGender,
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
  const genderSlider = useSlidingIndicator<HTMLDivElement>(gender);

  const topCard = deck[0];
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

  const genderStrip = (
    <div className="px-4 pt-3 sm:pt-4">
      <div
        ref={genderSlider.containerRef}
        role="group"
        aria-label="Filter by baby gender"
        className="relative inline-flex items-center overflow-hidden rounded-full bg-subtle p-0.5"
      >
        <span
          aria-hidden="true"
          style={genderSlider.indicatorStyle}
          className={`pointer-events-none absolute top-0 left-0 z-0 rounded-full bg-surface shadow-xs ${
            genderSlider.animated ? 'sliding-pill' : ''
          }`}
        />
        {GENDER_OPTIONS.map((opt) => {
          const active = gender === opt.id;
          return (
            <button
              key={opt.id}
              ref={genderSlider.setItemRef(opt.id)}
              type="button"
              aria-pressed={active}
              onClick={() => onSelectGender(opt.id)}
              className={`relative z-10 rounded-full px-3.5 py-1.5 text-xs transition-colors duration-200 cursor-pointer ${
                active ? 'font-semibold text-ink' : 'font-medium text-ink-secondary hover:text-ink'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );

  if (deck.length === 0) {
    return (
      <div className="flex w-full flex-1 flex-col items-center pb-[calc(3.85rem+var(--mobile-nav-pb))] md:pb-0">
        {genderStrip}
        <div className="animate-modal-in mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-5 py-12 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-sage-soft text-sage">
            <Sparkles className="h-6 w-6" strokeWidth={1.7} />
          </div>
          <h2 className="mt-5 font-serif text-2xl sm:text-[28px] font-normal tracking-[-0.02em] text-ink">
            {matchingPoolCount === 0
              ? 'No names match these filters'
              : 'You’ve seen every name here'}
          </h2>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-ink-secondary">
            {matchingPoolCount === 0
              ? 'Try broadening your selected cultural regions or starting letters to discover more names.'
              : 'Review your shortlist, adjust filters for more origins, or bring back passed names.'}
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onGoToShortlist}
              className="inline-flex items-center gap-2 rounded-full bg-sage-fill px-5 py-2.5 text-sm font-medium text-on-accent transition-[background-color,transform] duration-150 hover:bg-sage-hover active:scale-[0.98] cursor-pointer"
            >
              <Heart className="h-4 w-4 fill-current" />
              View Shortlist
            </button>

            {hasExtraFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-[border-color,background-color] duration-150 hover:border-line-strong hover:bg-subtle cursor-pointer"
              >
                <SlidersHorizontal className="h-4 w-4" strokeWidth={1.8} />
                Clear Filters
              </button>
            )}

            {passedCount > 0 && (
              <button
                type="button"
                onClick={onResetPassed}
                className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-[border-color,background-color] duration-150 hover:border-line-strong hover:bg-subtle cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" strokeWidth={1.8} />
                Re-swipe Passed ({passedCount})
              </button>
            )}

            {!hasExtraFilters && matchingPoolCount === 0 && (
              <button
                type="button"
                onClick={onOpenFilters}
                className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-[border-color,background-color] duration-150 hover:border-line-strong hover:bg-subtle cursor-pointer"
              >
                Open Filters
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-1 flex-col items-center justify-between pb-[calc(3.85rem+var(--mobile-nav-pb))] md:pb-0">
      {/* Top Gender Strip */}
      {genderStrip}

      {/* Full-Width Paint-Contained Swipe Stage */}
      <div className="swipe-stage relative isolate flex w-full flex-1 items-center justify-center overflow-hidden px-5 py-3 sm:py-4">
        {/* Sparkle celebration on Top Pick */}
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
                className={`sparkle-particle absolute h-2 w-2 rounded-full ${vec.colorClass}`}
              />
            ))}
          </div>
        )}

        {/* Centered Stationery Card Slot */}
        <div className="relative h-[min(55dvh,436px)] min-h-[324px] w-full max-w-[356px] sm:h-[min(57dvh,464px)] sm:max-w-[396px]">
          {/* Single static tilted paper edge behind the active pair to evoke stacked stationery */}
          {deck.length > 2 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 -rotate-[2.2deg] rounded-[26px] border border-line/70 bg-surface/55"
            />
          )}

          {/* Render back-to-front so active card sits on top */}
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
        </div>
      </div>

      {/* Sculptural Action Dock cleanly below the card */}
      <div className="flex items-center justify-center gap-4 px-6 pt-1 pb-4 sm:gap-5 sm:pt-2 sm:pb-7">
        {/* Undo */}
        <div ref={setActionButtonRef('undo')} className="will-change-transform">
          <button
            type="button"
            onClick={handleUndo}
            disabled={!undoAvailable}
            aria-label="Undo last swipe"
            title="Undo (Z)"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface text-ink-muted paper-btn transition-[transform,background-color,border-color,color] duration-150 hover:border-line-strong hover:text-ink active:scale-92 disabled:opacity-35 disabled:hover:border-line disabled:hover:text-ink-muted disabled:active:scale-100 cursor-pointer disabled:cursor-not-allowed"
          >
            <RotateCcw className="h-4 w-4" strokeWidth={1.85} />
          </button>
        </div>

        {/* Pass */}
        <div ref={setActionButtonRef('left')} className="will-change-transform">
          <button
            type="button"
            onClick={() => handleTrigger('left')}
            aria-label="Pass on this name"
            title="Pass (Left Arrow)"
            className="flex h-14 w-14 sm:h-[60px] sm:w-[60px] items-center justify-center rounded-full border border-line bg-surface text-rose paper-btn transition-[transform,background-color,border-color,color] duration-150 hover:border-rose/40 hover:bg-rose-soft active:scale-92 cursor-pointer"
          >
            <X className="h-6 w-6 stroke-[2.2]" />
          </button>
        </div>

        {/* Top Pick */}
        <div ref={setActionButtonRef('up')} className="will-change-transform">
          <button
            type="button"
            onClick={() => handleTrigger('up')}
            aria-label="Mark as Top Pick"
            title="Top Pick (Up Arrow)"
            className="flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full border border-line bg-surface text-brass paper-btn transition-[transform,background-color,border-color,color] duration-150 hover:border-brass/40 hover:bg-brass-soft active:scale-92 cursor-pointer"
          >
            <Star className="h-[18px] w-[18px]" strokeWidth={1.9} />
          </button>
        </div>

        {/* Shortlist */}
        <div ref={setActionButtonRef('right')} className="will-change-transform">
          <button
            type="button"
            onClick={() => handleTrigger('right')}
            aria-label="Shortlist this name"
            title="Shortlist (Right Arrow)"
            className="flex h-14 w-14 sm:h-[60px] sm:w-[60px] items-center justify-center rounded-full border border-line bg-surface text-sage paper-btn transition-[transform,background-color,border-color,color] duration-150 hover:border-sage/40 hover:bg-sage-soft active:scale-92 cursor-pointer"
          >
            <Heart className="h-6 w-6 fill-current" />
          </button>
        </div>
      </div>
    </div>
  );
}
