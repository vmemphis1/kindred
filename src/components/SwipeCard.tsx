import { useEffect, useRef, useState } from 'react';
import { Globe2, Heart, Sparkles, Star, Volume2, X } from 'lucide-react';
import { REGIONS, type BabyName } from '../types';
import { canSpeak, speakName } from '../utils/speech';

export type SwipeDirection = 'left' | 'right' | 'up';

interface SwipeCardProps {
  item: BabyName;
  surname: string;
  isTop: boolean;
  stackIndex: number; // 0 = top, 1 = second, 2 = third
  dragProgressOfTop: number; // 0..1 from top card
  programmaticExit: SwipeDirection | null;
  onDragProgressChange?: (progress: number) => void;
  onSwipeComplete?: (direction: SwipeDirection) => void;
  showGestureHint?: boolean;
}

const REGION_META_MAP = new Map(REGIONS.map((r) => [r.id, r]));

const GENDER_BADGE: Record<BabyName['gender'], { label: string; bg: string; text: string; dot: string }> = {
  girl: { label: 'Girl', bg: 'bg-[#FDF0F0]', text: 'text-[#A23D43]', dot: 'bg-[#C95D63]' },
  boy: { label: 'Boy', bg: 'bg-[#EEF5F9]', text: 'text-[#29536B]', dot: 'bg-[#3B6E8C]' },
  unisex: { label: 'Unisex', bg: 'bg-[#EFF6F1]', text: 'text-[#2F5D3D]', dot: 'bg-[#4A7C59]' },
};

export function SwipeCard({
  item,
  surname,
  isTop,
  stackIndex,
  dragProgressOfTop,
  programmaticExit,
  onDragProgressChange,
  onSwipeComplete,
  showGestureHint,
}: SwipeCardProps) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [exiting, setExiting] = useState<SwipeDirection | null>(null);

  const dragStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const hasCompletedRef = useRef(false);

  const speechAvailable = canSpeak();
  const regionMeta = REGION_META_MAP.get(item.region);
  const genderStyle = GENDER_BADGE[item.gender];

  // Trigger exit when parent clicks Pass / Like / Super-Like or presses keyboard arrow
  useEffect(() => {
    if (!isTop || !programmaticExit || exiting) return;
    triggerExit(programmaticExit);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [programmaticExit, isTop]);

  const triggerExit = (direction: SwipeDirection) => {
    if (hasCompletedRef.current) return;
    hasCompletedRef.current = true;
    setIsDragging(false);
    setExiting(direction);
    onDragProgressChange?.(1);

    if (direction === 'right') {
      setOffset({ x: 560, y: 36 });
    } else if (direction === 'left') {
      setOffset({ x: -560, y: 36 });
    } else {
      setOffset({ x: 0, y: -560 });
    }

    window.setTimeout(() => {
      onSwipeComplete?.(direction);
    }, 260);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isTop || exiting) return;
    // Let clicks on interactive buttons (like speech) pass through cleanly
    if ((e.target as HTMLElement).closest('button')) return;

    dragStartRef.current = { x: e.clientX, y: e.clientY, time: performance.now() };
    setIsDragging(true);
    cardRef.current?.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current || !isTop || exiting) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setOffset({ x: dx, y: dy });

    const progress = Math.min(1, Math.max(Math.abs(dx) / 140, Math.max(0, -dy) / 130));
    onDragProgressChange?.(progress);
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    if (cardRef.current?.hasPointerCapture(e.pointerId)) {
      cardRef.current.releasePointerCapture(e.pointerId);
    }

    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    const dt = Math.max(16, performance.now() - dragStartRef.current.time);
    const vx = dx / dt; // px/ms
    const vy = dy / dt;

    dragStartRef.current = null;
    setIsDragging(false);

    // Determine whether swipe crossed distance or velocity threshold
    if (dx > 105 || (dx > 52 && vx > 0.42)) {
      triggerExit('right');
    } else if (dx < -105 || (dx < -52 && vx < -0.42)) {
      triggerExit('left');
    } else if (dy < -105 && Math.abs(dx) < 95) {
      triggerExit('up');
    } else if (dy < -65 && vy < -0.5 && Math.abs(dx) < 85) {
      triggerExit('up');
    } else {
      // Snap back smoothly
      setOffset({ x: 0, y: 0 });
      onDragProgressChange?.(0);
    }
  };

  // Compute card transform & opacity
  let transform = '';
  let opacity = 1;
  let transition = isDragging
    ? 'none'
    : 'transform 0.34s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.28s ease';

  if (isTop) {
    const rotation = exiting === 'up' ? 0 : offset.x * 0.048;
    transform = `translate3d(${offset.x}px, ${offset.y}px, 0) rotate(${rotation}deg)`;
    if (exiting) {
      opacity = 0;
      transition = 'transform 0.27s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.24s ease';
    }
  } else {
    const p = dragProgressOfTop;
    const baseScale = stackIndex === 1 ? 0.945 : 0.89;
    const targetScale = stackIndex === 1 ? 1 : 0.945;
    const scale = baseScale + (targetScale - baseScale) * p;

    const baseY = stackIndex === 1 ? 15 : 30;
    const targetY = stackIndex === 1 ? 0 : 15;
    const ty = baseY + (targetY - baseY) * p;

    transform = `translate3d(0, ${ty}px, 0) scale(${scale})`;
    opacity = stackIndex === 1 ? 0.92 + 0.08 * p : 0.65 + 0.27 * p;
    transition = p > 0 ? 'transform 0.08s linear, opacity 0.08s linear' : 'transform 0.32s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.3s ease';
  }

  // Stamp intensities (0..1)
  const rightStamp = exiting === 'right' ? 1 : Math.min(1, Math.max(0, (offset.x - 24) / 88));
  const leftStamp = exiting === 'left' ? 1 : Math.min(1, Math.max(0, (-offset.x - 24) / 88));
  const upStamp =
    exiting === 'up'
      ? 1
      : Math.abs(offset.x) < 90
        ? Math.min(1, Math.max(0, (-offset.y - 30) / 80))
        : 0;

  // Dynamic font size so short and long names look equally editorial
  const nameLen = item.name.length;
  const nameSizeClass =
    nameLen <= 6
      ? 'text-[52px] sm:text-[60px]'
      : nameLen <= 10
        ? 'text-[44px] sm:text-[52px]'
        : 'text-[34px] sm:text-[42px]';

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
      className={`absolute inset-0 flex flex-col justify-between overflow-hidden rounded-[30px] border border-[#E9E0D2] bg-white select-none ${
        isTop
          ? 'card-shadow cursor-grab active:cursor-grabbing'
          : 'card-shadow-back pointer-events-none'
      }`}
    >
      {/* Subtle cultural accent stripe along top */}
      <div
        className="h-1.5 w-full shrink-0"
        style={{ backgroundColor: regionMeta?.accent ?? '#E06354' }}
      />

      {/* Swipe visual tint overlay */}
      {isTop && (rightStamp > 0 || leftStamp > 0 || upStamp > 0) && (
        <div
          className="pointer-events-none absolute inset-0 z-10"
          style={{
            backgroundColor:
              rightStamp > 0
                ? `rgba(46, 125, 91, ${rightStamp * 0.08})`
                : leftStamp > 0
                  ? `rgba(180, 75, 65, ${leftStamp * 0.08})`
                  : `rgba(212, 148, 42, ${upStamp * 0.1})`,
          }}
        />
      )}

      {/* SHORTLIST Stamp */}
      {isTop && rightStamp > 0.04 && (
        <div
          style={{ opacity: rightStamp }}
          className="pointer-events-none absolute top-9 left-6 z-20 -rotate-12 rounded-xl border-[3px] border-[#2E7D5B] bg-white/92 px-3.5 py-1.5 shadow-sm"
        >
          <span className="flex items-center gap-1.5 text-base font-extrabold tracking-wider text-[#2E7D5B] uppercase">
            <Heart className="h-4 w-4 fill-current" />
            Shortlist
          </span>
        </div>
      )}

      {/* PASS Stamp */}
      {isTop && leftStamp > 0.04 && (
        <div
          style={{ opacity: leftStamp }}
          className="pointer-events-none absolute top-9 right-6 z-20 rotate-12 rounded-xl border-[3px] border-[#C45549] bg-white/92 px-3.5 py-1.5 shadow-sm"
        >
          <span className="flex items-center gap-1.5 text-base font-extrabold tracking-wider text-[#C45549] uppercase">
            <X className="h-4.5 w-4.5 stroke-[2.8]" />
            Pass
          </span>
        </div>
      )}

      {/* TOP PICK Stamp */}
      {isTop && upStamp > 0.04 && (
        <div
          style={{ opacity: upStamp }}
          className="pointer-events-none absolute bottom-20 left-1/2 z-20 -translate-x-1/2 rounded-xl border-[3px] border-[#D4942A] bg-white/95 px-4 py-1.5 shadow-sm"
        >
          <span className="flex items-center gap-1.5 text-base font-extrabold tracking-wider text-[#B67A17] uppercase whitespace-nowrap">
            <Star className="h-4 w-4 fill-current" />
            Top Pick
          </span>
        </div>
      )}

      {/* Card Body */}
      <div className="relative z-0 flex flex-1 flex-col justify-between px-6 pt-5 pb-6 sm:px-8 sm:pt-6 sm:pb-7">
        {/* Top Metadata Row */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#ECE4D8] bg-[#FAF7F2] px-3 py-1 text-xs font-semibold text-[#4E463F]">
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: regionMeta?.accent ?? '#E06354' }}
              />
              {item.origin}
            </span>
          </div>

          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${genderStyle.bg} ${genderStyle.text}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${genderStyle.dot}`} />
            {genderStyle.label}
          </span>
        </div>

        {/* Center Hero Name + Pronunciation */}
        <div className="my-auto py-3 text-center">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-medium tracking-widest text-[#9C9084] uppercase">
            <Globe2 className="h-3 w-3" />
            <span>{regionMeta?.shortLabel ?? item.region}</span>
          </div>

          <h2
            className={`mt-2 font-serif leading-[1.06] font-semibold tracking-tight text-[#1F1C19] ${nameSizeClass}`}
          >
            {item.name}
          </h2>

          {cleanSurname && (
            <p className="mt-1 font-serif text-xl italic text-[#8D8176]">
              {item.name} {cleanSurname}
            </p>
          )}

          {/* Pronunciation pill + audio trigger */}
          <div className="mt-3.5 inline-flex items-center gap-1.5 rounded-full border border-[#EFE8DC] bg-[#FAF7F2] px-3.5 py-1.5">
            <span className="text-xs font-medium tracking-wide text-[#6A6056]">
              /{item.pronunciation}/
            </span>
            {speechAvailable && isTop && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  speakName(cleanSurname ? `${item.name} ${cleanSurname}` : item.name);
                }}
                aria-label={`Pronounce ${item.name}`}
                title="Listen to pronunciation"
                className="ml-0.5 flex h-6 w-6 items-center justify-center rounded-full text-[#8B7E72] transition-colors hover:bg-[#ECE3D5] hover:text-[#1F1C19] cursor-pointer"
              >
                <Volume2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Meaning Editorial Box */}
          <div className="mx-auto mt-5 max-w-[310px] rounded-2xl border border-[#EFE7DA] bg-[#FCF9F4] px-4.5 py-3.5">
            <p className="text-[10px] font-bold tracking-[0.14em] text-[#9B8E80] uppercase">
              Meaning
            </p>
            <p className="mt-1 font-serif text-[17px] leading-snug text-[#2F2A25]">
              “{item.meaning}”
            </p>
          </div>
        </div>

        {/* Bottom Vibes + Syllables */}
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F2EBE0] pt-3.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {item.vibes.map((vibe) => (
                <span
                  key={vibe}
                  className="inline-flex items-center gap-1 rounded-full bg-[#F5EFE6] px-2.5 py-1 text-[11px] font-medium text-[#5E544B]"
                >
                  <Sparkles className="h-2.5 w-2.5 text-[#C7935B]" />
                  {vibe}
                </span>
              ))}
            </div>
            <span className="text-[11px] font-medium text-[#9A8F83]">
              {item.syllables} {item.syllables === 1 ? 'syllable' : 'syllables'}
            </span>
          </div>

          {showGestureHint && isTop && (
            <p className="text-center text-[11px] text-[#A2978C]">
              Drag right to shortlist · left to pass · up for Top Pick
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
