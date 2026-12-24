import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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

interface TopPickMote {
  kind: 'star' | 'glint';
  tx: string;
  ty: string;
  size: number;
  delay: string;
  rot: string;
  scale: string;
}

const TOP_PICK_MOTES: TopPickMote[] = [
  { kind: 'star', tx: '-64px', ty: '-36px', size: 11, delay: '15ms', rot: '-28deg', scale: '1' },
  { kind: 'star', tx: '64px', ty: '-34px', size: 10, delay: '35ms', rot: '32deg', scale: '0.95' },
  { kind: 'star', tx: '-28px', ty: '-66px', size: 9, delay: '50ms', rot: '-20deg', scale: '0.9' },
  { kind: 'star', tx: '30px', ty: '-64px', size: 11, delay: '25ms', rot: '24deg', scale: '1' },
  { kind: 'star', tx: '-76px', ty: '8px', size: 8, delay: '65ms', rot: '-40deg', scale: '0.85' },
  { kind: 'star', tx: '76px', ty: '10px', size: 8, delay: '75ms', rot: '40deg', scale: '0.85' },
  { kind: 'glint', tx: '-46px', ty: '-52px', size: 4, delay: '40ms', rot: '0deg', scale: '1' },
  { kind: 'glint', tx: '48px', ty: '-50px', size: 4, delay: '60ms', rot: '0deg', scale: '1' },
  { kind: 'glint', tx: '0px', ty: '-76px', size: 4, delay: '10ms', rot: '0deg', scale: '1' },
  { kind: 'glint', tx: '-44px', ty: '26px', size: 3.5, delay: '85ms', rot: '0deg', scale: '0.9' },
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
  const [topPickBurstKey, setTopPickBurstKey] = useState<number | null>(null);
  const [starPulse, setStarPulse] = useState(false);
  const burstTimerRef = useRef<number | null>(null);
  const starTimerRef = useRef<number | null>(null);
  const genderSlider = useSlidingIndicator<HTMLDivElement>(gender);

  useEffect(() => {
    return () => {
      if (burstTimerRef.current) window.clearTimeout(burstTimerRef.current);
      if (starTimerRef.current) window.clearTimeout(starTimerRef.current);
    };
  }, []);

  const topCard = deck[0];
  const visibleCards = useMemo(() => deck.slice(0, 2), [deck]);

  const handleCardComplete = useCallback(
    (item: BabyName, direction: SwipeDirection) => {
      const decision = direction === 'right' ? 'like' : direction === 'up' ? 'super' : 'pass';
      if (decision === 'super') {
        if (burstTimerRef.current) window.clearTimeout(burstTimerRef.current);
        if (starTimerRef.current) window.clearTimeout(starTimerRef.current);

        setTopPickBurstKey((k) => (k ?? 0) + 1);
        setStarPulse(false);
        requestAnimationFrame(() => setStarPulse(true));

        burstTimerRef.current = window.setTimeout(() => {
          setTopPickBurstKey(null);
        }, 880);
        starTimerRef.current = window.setTimeout(() => {
          setStarPulse(false);
        }, 520);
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
      // While a dialog is open, keys are not meant for the cards behind it.
      if (document.querySelector('[aria-modal="true"]')) return;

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
        {/* Heirloom brass celebration in the upper wake of a Top Pick */}
        {topPickBurstKey !== null && (
          <div
            key={topPickBurstKey}
            aria-hidden="true"
            className="pointer-events-none absolute top-[18%] left-1/2 z-50 sm:top-[20%]"
          >
            {/* Fine expanding brass hairline halo */}
            <span className="top-pick-halo absolute top-0 left-0 h-14 w-14 rounded-full border border-brass/55" />

            {/* Central 4-point brass star emblem */}
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="currentColor"
              className="top-pick-emblem absolute top-0 left-0 h-7 w-7 text-brass"
            >
              <path d="M12 2.2C12.82 8.1 14.4 9.68 21.8 12C14.4 14.32 12.82 15.9 12 21.8C11.18 15.9 9.6 14.32 2.2 12C9.6 9.68 11.18 8.1 12 2.2Z" />
            </svg>

            {/* Delicate upward arc of brass 4-point mini-stars and micro-glints */}
            {TOP_PICK_MOTES.map((mote, i) => {
              const style = {
                '--tx': mote.tx,
                '--ty': mote.ty,
                '--delay': mote.delay,
                '--rot': mote.rot,
                '--s': mote.scale,
                width: `${mote.size}px`,
                height: `${mote.size}px`,
              } as React.CSSProperties;

              return mote.kind === 'star' ? (
                <svg
                  key={i}
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 16 16"
                  fill="currentColor"
                  style={style}
                  className="top-pick-mote absolute top-0 left-0 text-brass"
                >
                  <path d="M8 1.5C8.55 5.4 9.6 6.45 14.5 8C9.6 9.55 8.55 10.6 8 14.5C7.45 10.6 6.4 9.55 1.5 8C6.4 6.45 7.45 5.4 8 1.5Z" />
                </svg>
              ) : (
                <span
                  key={i}
                  style={style}
                  className="top-pick-mote absolute top-0 left-0 rounded-full bg-brass/75"
                />
              );
            })}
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
            className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full border text-brass paper-btn transition-[transform,background-color,border-color,color] duration-150 active:scale-92 cursor-pointer ${
              starPulse
                ? 'border-brass/50 bg-stamp-brass'
                : 'border-line bg-surface hover:border-brass/40 hover:bg-brass-soft'
            }`}
          >
            <Star
              className={`h-[18px] w-[18px] ${starPulse ? 'fill-current animate-heart-pop' : ''}`}
              strokeWidth={1.9}
            />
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
