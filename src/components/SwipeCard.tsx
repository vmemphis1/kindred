import { memo, useLayoutEffect, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { Globe2, Heart, Star, X } from 'lucide-react';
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

const GENDER_LABEL: Record<BabyName['gender'], string> = {
  girl: 'Girl',
  boy: 'Boy',
  unisex: 'Unisex',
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

  // Dynamic font size so short and long names command the full-screen canvas cleanly
  const nameLen = item.name.length;
  const nameSizeClass =
    nameLen <= 6
      ? 'text-[52px] sm:text-[68px] md:text-[80px]'
      : nameLen <= 10
        ? 'text-[44px] sm:text-[58px] md:text-[68px]'
        : 'text-[34px] sm:text-[46px] md:text-[54px]';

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
      className={`swipe-card-layer absolute inset-0 flex flex-col justify-between rounded-[28px] sm:rounded-[32px] border border-[#E9E0D2] bg-white select-none dark:border-[#362F2A] dark:bg-[#211D1A] ${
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
            className="pointer-events-none absolute top-14 left-5 sm:top-16 sm:left-8 md:top-18 md:left-10 z-20 -rotate-12"
          >
            <div
              ref={rightStampRef}
              className="swipe-overlay-layer rounded-xl border-[3px] border-[#2E7D5B] bg-white/92 px-3 py-1 sm:px-4 sm:py-1.5 shadow-sm dark:border-[#4DB887] dark:bg-[#1D1917]/92"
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
            className="pointer-events-none absolute top-14 right-5 sm:top-16 sm:right-8 md:top-18 md:right-10 z-20 rotate-12"
          >
            <div
              ref={leftStampRef}
              className="swipe-overlay-layer rounded-xl border-[3px] border-[#C45549] bg-white/92 px-3 py-1 sm:px-4 sm:py-1.5 shadow-sm dark:border-[#EB7C70] dark:bg-[#1D1917]/92"
            >
              <span className="flex items-center gap-1.5 text-sm sm:text-base font-extrabold tracking-wider text-[#C45549] uppercase dark:text-[#F0877B]">
                <X className="h-4 w-4 sm:h-4.5 sm:w-4.5 stroke-[2.8]" />
                Pass
              </span>
            </div>
          </div>

          {/* TOP PICK Stamp — sits cleanly above the overlaid action buttons */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-25 sm:bottom-29 md:bottom-31 z-20 flex justify-center"
          >
            <div
              ref={upStampRef}
              className="swipe-overlay-layer rounded-xl border-[3px] border-[#D4942A] bg-white/95 px-3.5 py-1 sm:px-4.5 sm:py-1.5 shadow-sm dark:border-[#EBB34B] dark:bg-[#1D1917]/94"
            >
              <span className="flex items-center gap-1.5 text-sm sm:text-base font-extrabold tracking-wider text-[#B67A17] uppercase whitespace-nowrap dark:text-[#F2BE5C]">
                <Star className="h-3.5 w-3.5 sm:h-4 sm:w-4 fill-current" />
                Top Pick
              </span>
            </div>
          </div>
        </>
      )}

      {/* Card Body — reserves bottom clearance for the action dock overlaid on the card */}
      <div className="relative z-0 flex flex-1 flex-col px-5 pt-5 pb-24 sm:px-8 sm:pt-7 sm:pb-28 md:px-10 md:pt-8 md:pb-30">
        {/* Top Metadata Row */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center rounded-full border border-[#ECE4D8] bg-[#FAF7F2] px-3 py-1 sm:px-3.5 sm:py-1 text-xs sm:text-[13px] font-semibold text-[#4E463F] dark:border-[#39322C] dark:bg-[#29231F] dark:text-[#D9CFC4]">
              {item.origin}
            </span>
          </div>

          <span className="inline-flex shrink-0 items-center rounded-full bg-[#F4EEE6] px-3 py-1 sm:px-3.5 sm:py-1 text-xs sm:text-[13px] font-semibold text-[#6A6056] dark:bg-[#2C2622] dark:text-[#CFC5BA]">
            {GENDER_LABEL[item.gender]}
          </span>
        </div>

        {/* Center Hero Name + Pronunciation */}
        <div className="my-auto flex flex-col items-center py-3 text-center">
          <div className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-medium tracking-[0.16em] text-[#9C9084] uppercase dark:text-[#9D9185]">
            <Globe2 className="h-3.5 w-3.5" />
            <span>{regionMeta?.shortLabel ?? item.region}</span>
          </div>

          <h2
            className={`mt-2 sm:mt-2.5 font-serif leading-[1.04] font-semibold tracking-tight text-[#1F1C19] dark:text-[#F4EFE9] ${nameSizeClass}`}
          >
            {item.name}
          </h2>

          {cleanSurname && (
            <p className="mt-1 sm:mt-2 font-serif text-lg sm:text-2xl font-medium text-[#8D8176] dark:text-[#9D9185]">
              {item.name} {cleanSurname}
            </p>
          )}

          {/* Pronunciation pill: tap to hear the name */}
          <PronounceButton
            item={item}
            variant="pill"
            className="mt-3.5 sm:mt-5"
            shortcutHint={isTop ? 'P' : undefined}
            tabIndex={isTop ? undefined : -1}
          />

          {/* Meaning Editorial Box */}
          <div className="mx-auto mt-5 sm:mt-7 w-full max-w-[330px] sm:max-w-[440px] rounded-2xl border border-[#EFE7DA] bg-[#FCF9F4] px-4.5 py-3.5 sm:px-6 sm:py-4.5 dark:border-[#39322C] dark:bg-[#28231E]">
            <p className="text-[10px] sm:text-[11px] font-bold tracking-[0.14em] text-[#9B8E80] uppercase dark:text-[#9D9185]">
              Meaning
            </p>
            <p className="mt-1 font-serif text-[16px] sm:text-[19px] leading-snug text-[#2F2A25] dark:text-[#E7DFD6]">
              “{item.meaning}”
            </p>
          </div>
        </div>
      </div>
    </div>
  );
});
