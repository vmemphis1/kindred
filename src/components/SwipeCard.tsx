import { memo, useLayoutEffect, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { Heart, Star, X } from 'lucide-react';
import type { CardDomHandles } from '../hooks/useSwipeController';
import type { BabyName } from '../types';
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
  stackIndex: number; // 0 = active full-bleed sheet, 1 = emerging next sheet
  registerCard: (id: string, handles: CardDomHandles | null) => void;
  pointerHandlers?: TopCardPointerHandlers;
}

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
  const rightStampRef = useRef<HTMLDivElement>(null);
  const leftStampRef = useRef<HTMLDivElement>(null);
  const upStampRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    registerCard(item.id, {
      root,
      rightStamp: rightStampRef.current,
      leftStamp: leftStampRef.current,
      upStamp: upStampRef.current,
    });

    return () => {
      registerCard(item.id, null);
    };
  }, [item.id, isTop, registerCard]);

  const initial = Array.from(item.name)[0] ?? '';

  // Expressive editorial scale tailored to name length across mobile & desktop screens
  const nameLen = item.name.length;
  const nameSizeClass =
    nameLen <= 6
      ? 'text-[62px] sm:text-[84px] md:text-[100px]'
      : nameLen <= 10
        ? 'text-[48px] sm:text-[68px] md:text-[82px]'
        : 'text-[38px] sm:text-[54px] md:text-[66px]';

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
        zIndex: 20 - stackIndex * 10,
        touchAction: isTop ? 'none' : 'auto',
      }}
      className={`absolute inset-0 select-none bg-[#FAF7F2] dark:bg-[#161311] ${
        isTop
          ? 'swipe-card-layer border-x border-[#1F1C19]/[0.07] dark:border-white/[0.08] cursor-grab active:cursor-grabbing'
          : 'swipe-card-layer-back pointer-events-none'
      }`}
    >
      {/* Static sculptural initial watermark — baked directly into the sheet with zero extra GPU layer */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-12 right-5 sm:top-12 sm:right-[7%] md:right-[10%] z-0 select-none font-serif text-[230px] sm:text-[340px] md:text-[430px] leading-none font-bold tracking-tighter text-[#1F1C19]/[0.045] dark:text-[#F4EFE9]/[0.036]"
      >
        {initial}
      </div>

      {/* Compact, compositor-promoted floating decision badges on the active sheet */}
      {isTop && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-14 sm:top-16 md:top-18 z-20 mx-auto flex max-w-5xl justify-between px-6 sm:px-8 md:px-10"
          >
            {/* SHORTLIST Badge */}
            <div className="-rotate-6">
              <div
                ref={rightStampRef}
                className="swipe-overlay-layer inline-flex items-center gap-2 rounded-full bg-[#2E7D5B] px-4 py-2 text-xs sm:text-sm font-extrabold tracking-[0.12em] text-white uppercase shadow-md shadow-[#2E7D5B]/20 dark:bg-[#3FA879] dark:text-[#0E1E16]"
              >
                <Heart className="h-3.5 w-3.5 sm:h-4 sm:w-4 fill-current" />
                Shortlist
              </div>
            </div>

            {/* PASS Badge */}
            <div className="rotate-6">
              <div
                ref={leftStampRef}
                className="swipe-overlay-layer inline-flex items-center gap-1.5 rounded-full bg-[#C45549] px-4 py-2 text-xs sm:text-sm font-extrabold tracking-[0.12em] text-white uppercase shadow-md shadow-[#C45549]/20 dark:bg-[#E87164] dark:text-[#230E0C]"
              >
                <X className="h-4 w-4 sm:h-4.5 sm:w-4.5 stroke-[2.8]" />
                Pass
              </div>
            </div>
          </div>

          {/* TOP PICK Badge — blooms cleanly in the open upper canvas */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-28 sm:top-32 md:top-36 z-20 flex justify-center"
          >
            <div
              ref={upStampRef}
              className="swipe-overlay-layer inline-flex items-center gap-2 rounded-full bg-[#D4942A] px-4.5 py-2 text-xs sm:text-sm font-extrabold tracking-[0.12em] text-white uppercase whitespace-nowrap shadow-md shadow-[#D4942A]/22 dark:bg-[#EBB34B] dark:text-[#241A08]"
            >
              <Star className="h-3.5 w-3.5 sm:h-4 sm:w-4 fill-current" />
              Top Pick
            </div>
          </div>
        </>
      )}

      {/* Full-Bleed Editorial Content — clean lower-third composition */}
      <div className="relative z-10 mx-auto flex h-full w-full max-w-5xl flex-col justify-between px-6 pt-5 pb-28 sm:px-8 sm:pt-7 sm:pb-34 md:px-10 md:pt-8 md:pb-38">
        {/* Quiet Editorial Masthead — Origin & Gender only */}
        <div className="flex items-center justify-between gap-4">
          <span className="text-[11px] sm:text-xs font-semibold tracking-[0.14em] text-[#5C534A] uppercase dark:text-[#C5BBB0]">
            {item.origin}
          </span>

          <span className="text-[11px] sm:text-xs font-medium tracking-wide text-[#84786C] dark:text-[#9D9185]">
            {GENDER_LABEL[item.gender]}
          </span>
        </div>

        {/* Lower-Third Hero Portrait — Left-aligned typography directly on the canvas */}
        <div className="mt-auto max-w-2xl pb-2 sm:pb-4">
          <h2
            className={`font-serif leading-[0.98] font-bold tracking-[-0.03em] text-[#1F1C19] dark:text-[#F4EFE9] ${nameSizeClass}`}
          >
            {item.name}
          </h2>

          {cleanSurname && (
            <p className="mt-1.5 sm:mt-2 font-serif text-xl sm:text-3xl font-medium tracking-[-0.01em] text-[#7D7166] dark:text-[#9F9387]">
              {item.name} {cleanSurname}
            </p>
          )}

          {/* Voice / Pronunciation Prompt Pill */}
          <div className="mt-4 sm:mt-5">
            <PronounceButton
              item={item}
              variant="pill"
              shortcutHint={isTop ? 'P' : undefined}
              tabIndex={isTop ? undefined : -1}
            />
          </div>

          {/* Unboxed Poetic Meaning Statement */}
          <div className="mt-6 sm:mt-8 max-w-xl">
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="h-px w-6 bg-[#1F1C19]/20 dark:bg-[#F4EFE9]/22"
              />
              <p className="text-[10px] sm:text-[11px] font-bold tracking-[0.16em] text-[#8D8073] uppercase dark:text-[#9A8E82]">
                Meaning
              </p>
            </div>
            <p className="mt-2 font-serif text-[21px] sm:text-[26px] md:text-[30px] leading-[1.3] font-medium tracking-[-0.01em] text-[#2B2622] dark:text-[#EDE6DD]">
              “{item.meaning}”
            </p>
          </div>
        </div>
      </div>
    </div>
  );
});
