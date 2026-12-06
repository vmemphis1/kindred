import { useEffect, useRef, useState } from 'react';
import { Globe2, Heart, Sparkles, Star, X } from 'lucide-react';
import { REGIONS, type BabyName } from '../types';
import { PronounceButton } from './PronounceButton';

export type SwipeDirection = 'left' | 'right' | 'up';

interface SwipeCardProps {
  item: BabyName;
  surname: string;
  isTop: boolean;
  stackIndex: number; // 0 = top, 1 = second, 2 = third
  dragProgressOfTop: number; // 0..1 from top card
  isTopDragging: boolean;
  programmaticExit: SwipeDirection | null;
  /** Undo: when this card mounts on top, fly it back in from where a swipe this way sent it. */
  enterFrom?: SwipeDirection | null;
  /** Undo pressed while this card is still flying out: pull it straight back. */
  rewind?: boolean;
  onExitStart?: () => void;
  onDragProgressChange?: (progress: number) => void;
  onDraggingChange?: (dragging: boolean) => void;
  onSwipeComplete?: (direction: SwipeDirection) => void;
}

interface ExitMotion {
  direction: SwipeDirection;
  durationMs: number;
  programmatic: boolean;
}

interface ReturnMotion {
  direction: SwipeDirection;
  phase: 'start' | 'settling';
}

// Where a button/keyboard swipe sends the card (see triggerExit); undo flies it back in from here
const OFFSCREEN_OFFSET: Record<SwipeDirection, { x: number; y: number }> = {
  right: { x: 460, y: 34 },
  left: { x: -460, y: 34 },
  up: { x: 0, y: -480 },
};
const RETURN_MS = 500;
const RETURN_STAMP_TRANSITION = `opacity ${Math.round(RETURN_MS * 0.5)}ms ease ${Math.round(RETURN_MS * 0.3)}ms`;

const TINT_CLASS: Record<SwipeDirection, string> = {
  right: 'bg-[#2E7D5B]/8 dark:bg-[#4DB887]/14',
  left: 'bg-[#B44B41]/8 dark:bg-[#EB7C70]/14',
  up: 'bg-[#D4942A]/10 dark:bg-[#EBB34B]/16',
};

// Resting pose of each stack layer; the 4th is hidden behind the 3rd so cards fade in/out
// smoothly as the stack advances on a swipe or shuffles back on undo
const STACK_LAYERS = [
  { scale: 1, y: 0, opacity: 1 },
  { scale: 0.945, y: 11, opacity: 0.92 },
  { scale: 0.89, y: 22, opacity: 0.65 },
  { scale: 0.89, y: 22, opacity: 0 },
];

const REGION_META_MAP = new Map(REGIONS.map((r) => [r.id, r]));

const GENDER_BADGE: Record<BabyName['gender'], { label: string; bg: string; text: string; dot: string }> = {
  girl: {
    label: 'Girl',
    bg: 'bg-[#FDF0F0] dark:bg-[#C95D63]/18',
    text: 'text-[#A23D43] dark:text-[#F09EA3]',
    dot: 'bg-[#C95D63] dark:bg-[#E27B81]',
  },
  boy: {
    label: 'Boy',
    bg: 'bg-[#EEF5F9] dark:bg-[#4A89AD]/20',
    text: 'text-[#29536B] dark:text-[#93C7E6]',
    dot: 'bg-[#3B6E8C] dark:bg-[#6BA8CC]',
  },
  unisex: {
    label: 'Unisex',
    bg: 'bg-[#EFF6F1] dark:bg-[#4A7C59]/22',
    text: 'text-[#2F5D3D] dark:text-[#9BD1AB]',
    dot: 'bg-[#4A7C59] dark:bg-[#6EA87F]',
  },
};

export function SwipeCard({
  item,
  surname,
  isTop,
  stackIndex,
  dragProgressOfTop,
  isTopDragging,
  programmaticExit,
  enterFrom,
  rewind,
  onExitStart,
  onDragProgressChange,
  onDraggingChange,
  onSwipeComplete,
}: SwipeCardProps) {
  const [offset, setOffset] = useState(() =>
    isTop && enterFrom ? OFFSCREEN_OFFSET[enterFrom] : { x: 0, y: 0 },
  );
  const [isDragging, setIsDragging] = useState(false);
  const [exitMotion, setExitMotion] = useState<ExitMotion | null>(null);
  const [exitFading, setExitFading] = useState(false);
  const [returnMotion, setReturnMotion] = useState<ReturnMotion | null>(() =>
    isTop && enterFrom ? { direction: enterFrom, phase: 'start' } : null,
  );

  const dragStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const samplesRef = useRef<Array<{ x: number; y: number; t: number }>>([]);
  const cardRef = useRef<HTMLDivElement>(null);
  const hasCompletedRef = useRef(false);
  const rafIdsRef = useRef<number[]>([]);
  const timerRef = useRef<number | null>(null);

  const regionMeta = REGION_META_MAP.get(item.region);
  const genderStyle = GENDER_BADGE[item.gender];
  const exiting = exitMotion?.direction ?? null;

  // Clean up any pending animation frames or timers on unmount
  useEffect(() => {
    return () => {
      for (const id of rafIdsRef.current) {
        window.cancelAnimationFrame(id);
      }
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const scheduleAfterPaint = (fn: () => void) => {
    const id1 = window.requestAnimationFrame(() => {
      const id2 = window.requestAnimationFrame(fn);
      rafIdsRef.current.push(id2);
    });
    rafIdsRef.current.push(id1);
  };

  const triggerExit = (
    direction: SwipeDirection,
    opts?: { programmatic?: boolean; currentX?: number; currentY?: number; vx?: number; vy?: number },
  ) => {
    if (hasCompletedRef.current) return;
    hasCompletedRef.current = true;

    const programmatic = Boolean(opts?.programmatic);
    const curX = opts?.currentX ?? 0;
    const curY = opts?.currentY ?? 0;
    const vx = opts?.vx ?? 0;
    const vy = opts?.vy ?? 0;

    // Natural glide duration: slightly faster for brisk flicks, unhurried for gentle drags & keyboard
    const releaseSpeed = Math.hypot(vx, vy);
    const durationMs = programmatic
      ? 470
      : Math.round(Math.max(360, Math.min(470, 460 - releaseSpeed * 85)));

    let targetX = curX;
    let targetY = curY;

    if (direction === 'right') {
      targetX = Math.max(460, curX + 340);
      targetY = programmatic
        ? 34
        : curY + Math.max(-120, Math.min(160, vy * 180 + 26));
    } else if (direction === 'left') {
      targetX = Math.min(-460, curX - 340);
      targetY = programmatic
        ? 34
        : curY + Math.max(-120, Math.min(160, vy * 180 + 26));
    } else {
      targetX = programmatic
        ? 0
        : curX + Math.max(-120, Math.min(120, vx * 160));
      targetY = Math.min(-480, curY - 360);
    }

    setIsDragging(false);
    onDraggingChange?.(false);
    setReturnMotion(null);
    setExitMotion({ direction, durationMs, programmatic });
    onExitStart?.();

    // Wait for browser to commit the non-'none' CSS transition before applying target transform
    scheduleAfterPaint(() => {
      setOffset({ x: targetX, y: targetY });
      setExitFading(true);
      onDragProgressChange?.(1);
    });

    timerRef.current = window.setTimeout(() => {
      onSwipeComplete?.(direction);
    }, durationMs + 20);
  };

  // Trigger exit when parent clicks Pass / Like / Super-Like or presses keyboard arrow
  useEffect(() => {
    if (!isTop || !programmaticExit || exitMotion) return;
    triggerExit(programmaticExit, { programmatic: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [programmaticExit, isTop]);

  // Undo: once the off-screen start pose has painted, glide back to centre
  useEffect(() => {
    if (returnMotion?.phase !== 'start') return;
    let innerId = 0;
    const outerId = window.requestAnimationFrame(() => {
      innerId = window.requestAnimationFrame(() => {
        setOffset({ x: 0, y: 0 });
        setReturnMotion((m) => (m ? { ...m, phase: 'settling' } : m));
      });
    });
    return () => {
      window.cancelAnimationFrame(outerId);
      window.cancelAnimationFrame(innerId);
    };
  }, [returnMotion?.phase]);

  useEffect(() => {
    if (returnMotion?.phase !== 'settling') return;
    const id = window.setTimeout(() => setReturnMotion(null), RETURN_MS + 40);
    return () => window.clearTimeout(id);
  }, [returnMotion]);

  // Undo pressed mid-exit: the swipe isn't recorded yet, so cancel it and reverse the flight
  useEffect(() => {
    if (!rewind || !exitMotion) return;
    for (const id of rafIdsRef.current) {
      window.cancelAnimationFrame(id);
    }
    rafIdsRef.current = [];
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    hasCompletedRef.current = false;
    setExitMotion(null);
    setExitFading(false);
    setOffset({ x: 0, y: 0 });
    setReturnMotion({ direction: exitMotion.direction, phase: 'settling' });
    onDragProgressChange?.(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rewind]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isTop || exitMotion) return;
    if ((e.target as HTMLElement).closest('button')) return;
    setReturnMotion(null);

    const now = performance.now();
    dragStartRef.current = { x: e.clientX, y: e.clientY, time: now };
    samplesRef.current = [{ x: e.clientX, y: e.clientY, t: now }];
    setIsDragging(true);
    onDraggingChange?.(true);
    cardRef.current?.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current || !isTop || exitMotion) return;
    const now = performance.now();
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setOffset({ x: dx, y: dy });

    // Keep recent ~90ms of pointer samples for accurate release velocity
    const samples = samplesRef.current;
    samples.push({ x: e.clientX, y: e.clientY, t: now });
    while (samples.length > 2 && now - samples[0].t > 90) {
      samples.shift();
    }

    const progress = Math.min(1, Math.max(Math.abs(dx) / 140, Math.max(0, -dy) / 130));
    onDragProgressChange?.(progress);
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    if (cardRef.current?.hasPointerCapture(e.pointerId)) {
      cardRef.current.releasePointerCapture(e.pointerId);
    }

    const now = performance.now();
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;

    // Measure recent release velocity rather than whole-gesture average
    const samples = samplesRef.current;
    const oldest = samples[0] ?? {
      x: dragStartRef.current.x,
      y: dragStartRef.current.y,
      t: dragStartRef.current.time,
    };
    const recentDt = Math.max(16, now - oldest.t);
    const vx = (e.clientX - oldest.x) / recentDt; // px/ms
    const vy = (e.clientY - oldest.y) / recentDt;

    dragStartRef.current = null;
    samplesRef.current = [];

    // Determine whether swipe crossed distance or velocity threshold
    if (dx > 105 || (dx > 52 && vx > 0.48)) {
      triggerExit('right', { currentX: dx, currentY: dy, vx, vy });
    } else if (dx < -105 || (dx < -52 && vx < -0.48)) {
      triggerExit('left', { currentX: dx, currentY: dy, vx, vy });
    } else if ((dy < -105 || (dy < -65 && vy < -0.52)) && Math.abs(dx) < 95) {
      triggerExit('up', { currentX: dx, currentY: dy, vx, vy });
    } else {
      // Smooth spring settle back to center
      setIsDragging(false);
      onDraggingChange?.(false);
      scheduleAfterPaint(() => {
        setOffset({ x: 0, y: 0 });
        onDragProgressChange?.(0);
      });
    }
  };

  // Compute card transform & opacity
  let transform = '';
  let opacity = 1;
  let transition = isDragging
    ? 'none'
    : 'transform 0.42s cubic-bezier(0.18, 1.14, 0.32, 1), opacity 0.3s ease';

  if (isTop) {
    const motionDirection = exiting ?? returnMotion?.direction;
    const rawRotation = motionDirection === 'up' ? offset.x * 0.015 : offset.x * 0.04;
    const rotation = Math.max(-18, Math.min(18, rawRotation));
    transform = `translate3d(${offset.x}px, ${offset.y}px, 0) rotate(${rotation}deg)`;
    if (exitMotion) {
      opacity = exitFading ? 0 : 1;
      const { durationMs, programmatic } = exitMotion;
      const curve = programmatic
        ? 'cubic-bezier(0.32, 0.08, 0.24, 1)'
        : 'cubic-bezier(0.22, 0.61, 0.36, 1)';
      const fadeDelay = Math.round(durationMs * 0.38);
      const fadeDuration = Math.round(durationMs * 0.58);
      transition = `transform ${durationMs}ms ${curve}, opacity ${fadeDuration}ms ease ${fadeDelay}ms`;
    } else if (returnMotion) {
      // Mirror of the exit: fade in early while flying back, decelerating into place
      if (returnMotion.phase === 'start') {
        opacity = 0;
        transition = 'none';
      } else {
        transition = `transform ${RETURN_MS}ms cubic-bezier(0.22, 1, 0.36, 1), opacity ${Math.round(RETURN_MS * 0.45)}ms ease-out`;
      }
    }
  } else {
    const p = dragProgressOfTop;
    const from = STACK_LAYERS[Math.min(stackIndex, STACK_LAYERS.length - 1)];
    const to = STACK_LAYERS[Math.min(stackIndex, STACK_LAYERS.length - 1) - 1];
    const scale = from.scale + (to.scale - from.scale) * p;
    const ty = from.y + (to.y - from.y) * p;

    transform = `translate3d(0, ${ty}px, 0) scale(${scale})`;
    opacity = from.opacity + (to.opacity - from.opacity) * p;
    transition = isTopDragging
      ? 'none'
      : 'transform 0.42s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.38s ease';
  }

  // Stamp intensities (0..1). While an undone card flies back, its stamp starts on and lifts as it lands.
  const returnStamp = returnMotion?.phase === 'start' ? 1 : 0;
  const stampFor = (direction: SwipeDirection, dragValue: number) =>
    exiting === direction ? 1 : returnMotion?.direction === direction ? returnStamp : dragValue;
  const rightStamp = stampFor('right', Math.min(1, Math.max(0, (offset.x - 24) / 88)));
  const leftStamp = stampFor('left', Math.min(1, Math.max(0, (-offset.x - 24) / 88)));
  const upStamp = stampFor(
    'up',
    Math.abs(offset.x) < 90 ? Math.min(1, Math.max(0, (-offset.y - 30) / 80)) : 0,
  );
  const showStamp = (direction: SwipeDirection, value: number) =>
    isTop && (value > 0.04 || returnMotion?.direction === direction);
  const stampTransition = returnMotion ? RETURN_STAMP_TRANSITION : undefined;

  const tintDirection: SwipeDirection | null = returnMotion
    ? returnMotion.direction
    : rightStamp > 0
      ? 'right'
      : leftStamp > 0
        ? 'left'
        : upStamp > 0
          ? 'up'
          : null;
  const tintOpacity =
    tintDirection === 'right' ? rightStamp : tintDirection === 'left' ? leftStamp : upStamp;

  // Dynamic font size so short and long names stay balanced on compact & desktop screens
  const nameLen = item.name.length;
  const nameSizeClass =
    nameLen <= 6
      ? 'text-[40px] sm:text-[58px]'
      : nameLen <= 10
        ? 'text-[34px] sm:text-[50px]'
        : 'text-[27px] sm:text-[40px]';

  const cleanSurname = surname.trim();

  return (
    <div
      ref={cardRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      style={{
        transform,
        opacity,
        transition,
        zIndex: 30 - stackIndex * 10,
        touchAction: isTop ? 'none' : 'auto',
      }}
      aria-hidden={stackIndex >= 3 || undefined}
      className={`absolute inset-0 flex flex-col justify-between overflow-hidden rounded-[24px] sm:rounded-[30px] border border-[#E9E0D2] bg-white select-none dark:border-[#362F2A] dark:bg-[#211D1A] ${
        isTop
          ? 'card-shadow will-change-transform cursor-grab active:cursor-grabbing'
          : 'card-shadow-back pointer-events-none'
      }`}
    >
      {/* Swipe visual tint overlay */}
      {isTop && tintDirection && (
        <div
          className={`pointer-events-none absolute inset-0 z-10 ${TINT_CLASS[tintDirection]}`}
          style={{ opacity: tintOpacity, transition: stampTransition }}
        />
      )}

      {/* SHORTLIST Stamp */}
      {showStamp('right', rightStamp) && (
        <div
          style={{ opacity: rightStamp, transition: stampTransition }}
          className="pointer-events-none absolute top-6 left-4 sm:top-9 sm:left-6 z-20 -rotate-12 rounded-xl border-[3px] border-[#2E7D5B] bg-white/92 px-2.5 py-1 sm:px-3.5 sm:py-1.5 shadow-sm dark:border-[#4DB887] dark:bg-[#1D1917]/92"
        >
          <span className="flex items-center gap-1.5 text-sm sm:text-base font-extrabold tracking-wider text-[#2E7D5B] uppercase dark:text-[#57C995]">
            <Heart className="h-3.5 w-3.5 sm:h-4 sm:w-4 fill-current" />
            Shortlist
          </span>
        </div>
      )}

      {/* PASS Stamp */}
      {showStamp('left', leftStamp) && (
        <div
          style={{ opacity: leftStamp, transition: stampTransition }}
          className="pointer-events-none absolute top-6 right-4 sm:top-9 sm:right-6 z-20 rotate-12 rounded-xl border-[3px] border-[#C45549] bg-white/92 px-2.5 py-1 sm:px-3.5 sm:py-1.5 shadow-sm dark:border-[#EB7C70] dark:bg-[#1D1917]/92"
        >
          <span className="flex items-center gap-1.5 text-sm sm:text-base font-extrabold tracking-wider text-[#C45549] uppercase dark:text-[#F0877B]">
            <X className="h-4 w-4 sm:h-4.5 sm:w-4.5 stroke-[2.8]" />
            Pass
          </span>
        </div>
      )}

      {/* TOP PICK Stamp */}
      {showStamp('up', upStamp) && (
        <div
          style={{ opacity: upStamp, transition: stampTransition }}
          className="pointer-events-none absolute bottom-14 sm:bottom-20 left-1/2 z-20 -translate-x-1/2 rounded-xl border-[3px] border-[#D4942A] bg-white/95 px-3 py-1 sm:px-4 sm:py-1.5 shadow-sm dark:border-[#EBB34B] dark:bg-[#1D1917]/94"
        >
          <span className="flex items-center gap-1.5 text-sm sm:text-base font-extrabold tracking-wider text-[#B67A17] uppercase whitespace-nowrap dark:text-[#F2BE5C]">
            <Star className="h-3.5 w-3.5 sm:h-4 sm:w-4 fill-current" />
            Top Pick
          </span>
        </div>
      )}

      {/* Card Body */}
      <div className="relative z-0 flex flex-1 flex-col justify-between px-4.5 pt-3.5 pb-4 sm:px-8 sm:pt-6 sm:pb-7">
        {/* Top Metadata Row */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#ECE4D8] bg-[#FAF7F2] px-2.5 py-0.5 sm:px-3 sm:py-1 text-[11px] sm:text-xs font-semibold text-[#4E463F] dark:border-[#39322C] dark:bg-[#29231F] dark:text-[#D9CFC4]">
              <span
                className="h-2 w-2 rounded-full shrink-0 dark:brightness-125"
                style={{ backgroundColor: regionMeta?.accent ?? '#E06354' }}
              />
              {item.origin}
            </span>
          </div>

          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 sm:px-3 sm:py-1 text-[11px] sm:text-xs font-semibold ${genderStyle.bg} ${genderStyle.text}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${genderStyle.dot}`} />
            {genderStyle.label}
          </span>
        </div>

        {/* Center Hero Name + Pronunciation */}
        <div className="my-auto py-1.5 sm:py-3 text-center">
          <div className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-medium tracking-widest text-[#9C9084] uppercase dark:text-[#9D9185]">
            <Globe2 className="h-3 w-3" />
            <span>{regionMeta?.shortLabel ?? item.region}</span>
          </div>

          <h2
            className={`mt-1.5 sm:mt-2 font-serif leading-[1.06] font-semibold tracking-tight text-[#1F1C19] dark:text-[#F4EFE9] ${nameSizeClass}`}
          >
            {item.name}
          </h2>

          {cleanSurname && (
            <p className="mt-0.5 sm:mt-1 font-serif text-base sm:text-xl font-medium text-[#8D8176] dark:text-[#9D9185]">
              {item.name} {cleanSurname}
            </p>
          )}

          {/* Pronunciation pill: tap to hear the name */}
          <PronounceButton
            item={item}
            variant="pill"
            className="mt-2 sm:mt-3.5"
            shortcutHint={isTop ? 'P' : undefined}
            tabIndex={isTop ? undefined : -1}
          />

          {/* Meaning Editorial Box */}
          <div className="mx-auto mt-3 sm:mt-5 max-w-[310px] rounded-xl sm:rounded-2xl border border-[#EFE7DA] bg-[#FCF9F4] px-3.5 py-2.5 sm:px-4.5 sm:py-3.5 dark:border-[#39322C] dark:bg-[#28231E]">
            <p className="text-[9px] sm:text-[10px] font-bold tracking-[0.14em] text-[#9B8E80] uppercase dark:text-[#9D9185]">
              Meaning
            </p>
            <p className="mt-0.5 sm:mt-1 font-serif text-[14px] sm:text-[17px] leading-snug text-[#2F2A25] dark:text-[#E7DFD6]">
              “{item.meaning}”
            </p>
          </div>
        </div>

        {/* Bottom Vibes */}
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F2EBE0] pt-2.5 sm:pt-3.5 dark:border-[#2F2925]">
            <div className="flex flex-wrap items-center gap-1.5">
              {item.vibes.map((vibe) => (
                <span
                  key={vibe}
                  className="inline-flex items-center gap-1 rounded-full bg-[#F5EFE6] px-2 py-0.5 sm:px-2.5 sm:py-1 text-[10px] sm:text-[11px] font-medium text-[#5E544B] dark:bg-[#2C2622] dark:text-[#CFC5BA]"
                >
                  <Sparkles className="h-2.5 w-2.5 text-[#C7935B] dark:text-[#DBA76B]" />
                  {vibe}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
