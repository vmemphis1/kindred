import { memo, useLayoutEffect, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { Globe2, Heart, Sparkles, Star, X } from 'lucide-react';
import type { CardDomHandles } from '../hooks/useSwipeController';
import { REGIONS, type BabyName } from '../types';
import { PronounceButton } from './PronounceButton';

export type { SwipeDirection } from '../hooks/useSwipeController';

export interface TopCardPointerHandlers {
  onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerUp: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerCancel: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onLostPointerCapture: (e: ReactPointerEvent<HTMLDivElement>) => void;
}

interface SwipeCardProps {
  item: BabyName;
  surname: string;
  isTop: boolean;
  stackIndex: number; // 0 = top, 1 = second, 2 = third, 3 = fading back layer
  registerCard: (id: string, handles: CardDomHandles | null) => void;
  pointerHandlers?: TopCardPointerHandlers;
}

const REGION_META_MAP = new Map(REGIONS.map((r) => [r.id, r]));

const GENDER_BADGE: Record<
  BabyName['gender'],
  { label: string; bg: string; text: string; dot: string }
> = {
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

export const SwipeCard = memo(function SwipeCard({
  item,
  surname,
  isTop,
  stackIndex,
  registerCard,
  pointerHandlers,
}: SwipeCardProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const rightTintRef = useRef<HTMLDivElement>(null);
  const leftTintRef = useRef<HTMLDivElement>(null);
  const upTintRef = useRef<HTMLDivElement>(null);
  const rightStampRef = useRef<HTMLDivElement>(null);
  const leftStampRef = useRef<HTMLDivElement>(null);
  const upStampRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    registerCard(item.id, {
      root,
      rightTint: rightTintRef.current,
      leftTint: leftTintRef.current,
      upTint: upTintRef.current,
      rightStamp: rightStampRef.current,
      leftStamp: leftStampRef.current,
      upStamp: upStampRef.current,
    });

    return () => {
      registerCard(item.id, null);
    };
  }, [item.id, isTop, registerCard]);

  const regionMeta = REGION_META_MAP.get(item.region);
  const genderStyle = GENDER_BADGE[item.gender];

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
      ref={rootRef}
      onPointerDown={isTop ? pointerHandlers?.onPointerDown : undefined}
      onPointerMove={isTop ? pointerHandlers?.onPointerMove : undefined}
      onPointerUp={isTop ? pointerHandlers?.onPointerUp : undefined}
      onPointerCancel={isTop ? pointerHandlers?.onPointerCancel : undefined}
      onLostPointerCapture={isTop ? pointerHandlers?.onLostPointerCapture : undefined}
      style={{
        zIndex: 30 - stackIndex * 10,
        touchAction: isTop ? 'none' : 'auto',
      }}
      aria-hidden={stackIndex >= 3 || undefined}
      className={`swipe-card-layer absolute inset-0 flex flex-col justify-between rounded-[24px] sm:rounded-[30px] border border-[#E9E0D2] bg-white select-none dark:border-[#362F2A] dark:bg-[#211D1A] ${
        isTop
          ? 'card-shadow cursor-grab active:cursor-grabbing'
          : 'card-shadow-back pointer-events-none'
      }`}
    >
      {/*
        Pre-mounted, compositor-promoted tint & stamp overlays on the top card.
        Keeping them mounted on isolated GPU layers avoids mid-drag DOM mounts
        and prevents opacity changes from repainting the card body and shadow.
      */}
      {isTop && (
        <>
          <div
            ref={rightTintRef}
            aria-hidden="true"
            className="swipe-overlay-layer pointer-events-none absolute inset-0 z-10 rounded-[inherit] bg-[#2E7D5B]/8 dark:bg-[#4DB887]/14"
          />
          <div
            ref={leftTintRef}
            aria-hidden="true"
            className="swipe-overlay-layer pointer-events-none absolute inset-0 z-10 rounded-[inherit] bg-[#B44B41]/8 dark:bg-[#EB7C70]/14"
          />
          <div
            ref={upTintRef}
            aria-hidden="true"
            className="swipe-overlay-layer pointer-events-none absolute inset-0 z-10 rounded-[inherit] bg-[#D4942A]/10 dark:bg-[#EBB34B]/16"
          />

          {/* SHORTLIST Stamp */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-6 left-4 sm:top-9 sm:left-6 z-20 -rotate-12"
          >
            <div
              ref={rightStampRef}
              className="swipe-overlay-layer rounded-xl border-[3px] border-[#2E7D5B] bg-white/92 px-2.5 py-1 sm:px-3.5 sm:py-1.5 shadow-sm dark:border-[#4DB887] dark:bg-[#1D1917]/92"
            >
              <span className="flex items-center gap-1.5 text-sm sm:text-base font-extrabold tracking-wider text-[#2E7D5B] uppercase dark:text-[#57C995]">
                <Heart className="h-3.5 w-3.5 sm:h-4 sm:w-4 fill-current" />
                Shortlist
              </span>
            </div>
          </div>

          {/* PASS Stamp */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-6 right-4 sm:top-9 sm:right-6 z-20 rotate-12"
          >
            <div
              ref={leftStampRef}
              className="swipe-overlay-layer rounded-xl border-[3px] border-[#C45549] bg-white/92 px-2.5 py-1 sm:px-3.5 sm:py-1.5 shadow-sm dark:border-[#EB7C70] dark:bg-[#1D1917]/92"
            >
              <span className="flex items-center gap-1.5 text-sm sm:text-base font-extrabold tracking-wider text-[#C45549] uppercase dark:text-[#F0877B]">
                <X className="h-4 w-4 sm:h-4.5 sm:w-4.5 stroke-[2.8]" />
                Pass
              </span>
            </div>
          </div>

          {/* TOP PICK Stamp */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-14 sm:bottom-20 z-20 flex justify-center"
          >
            <div
              ref={upStampRef}
              className="swipe-overlay-layer rounded-xl border-[3px] border-[#D4942A] bg-white/95 px-3 py-1 sm:px-4 sm:py-1.5 shadow-sm dark:border-[#EBB34B] dark:bg-[#1D1917]/94"
            >
              <span className="flex items-center gap-1.5 text-sm sm:text-base font-extrabold tracking-wider text-[#B67A17] uppercase whitespace-nowrap dark:text-[#F2BE5C]">
                <Star className="h-3.5 w-3.5 sm:h-4 sm:w-4 fill-current" />
                Top Pick
              </span>
            </div>
          </div>
        </>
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
});
