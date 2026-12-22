import { memo, useLayoutEffect, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { Heart, X } from 'lucide-react';
import type { BabyName } from '../types';
import type { CardDomHandles } from '../hooks/useSwipeController';
import { PronounceButton } from './PronounceButton';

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
  stackIndex: number;
  registerCard: (id: string, handles: CardDomHandles | null) => void;
  pointerHandlers?: TopCardPointerHandlers;
}

const GENDER_LABEL: Record<BabyName['gender'], string> = {
  girl: 'Girl',
  boy: 'Boy',
  unisex: 'Unisex',
};

function BotanicalSprig() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 112 112"
      fill="none"
      aria-hidden="true"
      className="pointer-events-none absolute right-3 bottom-3 h-24 w-24 sm:h-28 sm:w-28 text-sage/26 dark:text-sage/20"
    >
      <path
        d="M18 98C42 78 66 56 88 22"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M84 26C86 17 91 12 99 10C99 19 94 25 84 26Z"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      <path
        d="M72 44C62 41 56 35 55 26C65 28 71 34 72 44Z"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      <path
        d="M66 51C76 49 85 52 91 59C81 62 72 59 66 51Z"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      <path
        d="M52 65C41 62 34 55 33 46C43 48 50 55 52 65Z"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      <path
        d="M46 73C56 71 65 74 71 82C61 85 52 82 46 73Z"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      <path
        d="M32 85C22 83 16 77 14 69C23 70 30 76 32 85Z"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
    </svg>
  );
}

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
      rightStamp: isTop ? rightStampRef.current : null,
      leftStamp: isTop ? leftStampRef.current : null,
      upStamp: isTop ? upStampRef.current : null,
    });
    return () => {
      registerCard(item.id, null);
    };
  }, [item.id, isTop, registerCard]);

  const nameLen = item.name.length;
  const nameSizeClass =
    nameLen <= 6
      ? 'text-[48px] sm:text-[56px]'
      : nameLen <= 9
        ? 'text-[42px] sm:text-[50px]'
        : nameLen <= 12
          ? 'text-[36px] sm:text-[42px]'
          : 'text-[30px] sm:text-[36px]';

  const cleanSurname = surname.trim();

  return (
    <div
      ref={rootRef}
      role="article"
      aria-label={`${item.name}, ${GENDER_LABEL[item.gender]}, ${item.origin}`}
      onPointerDown={isTop ? pointerHandlers?.onPointerDown : undefined}
      onPointerMove={isTop ? pointerHandlers?.onPointerMove : undefined}
      onPointerUp={isTop ? pointerHandlers?.onPointerUp : undefined}
      onPointerCancel={isTop ? pointerHandlers?.onPointerCancel : undefined}
      onLostPointerCapture={isTop ? pointerHandlers?.onLostPointerCapture : undefined}
      style={{
        zIndex: 20 - stackIndex * 10,
        touchAction: isTop ? 'none' : 'auto',
      }}
      className={`absolute inset-0 flex flex-col overflow-hidden rounded-[26px] border border-line bg-surface paper-card select-none ${
        isTop
          ? 'swipe-card-layer cursor-grab active:cursor-grabbing'
          : 'swipe-card-layer-back pointer-events-none'
      }`}
    >
      {/* Static delicate botanical sprig baked directly into the stationery card */}
      <BotanicalSprig />

      {/* Compositor-promoted editorial decision seals */}
      {isTop && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-6 top-5 z-20 flex items-center justify-between sm:inset-x-8 sm:top-6"
          >
            <div
              ref={rightStampRef}
              className="swipe-overlay-layer inline-flex items-center gap-1.5 rounded-full border border-sage/35 bg-stamp-sage px-3.5 py-1.5 font-serif italic text-[15px] leading-none text-sage shadow-2xs"
            >
              <Heart className="h-3 w-3 shrink-0 fill-current" />
              <span>Shortlist</span>
            </div>

            <div
              ref={leftStampRef}
              className="swipe-overlay-layer inline-flex items-center gap-1.5 rounded-full border border-rose/35 bg-stamp-rose px-3.5 py-1.5 font-serif italic text-[15px] leading-none text-rose shadow-2xs"
            >
              <X className="h-3.5 w-3.5 shrink-0 stroke-[1.9]" />
              <span>Pass</span>
            </div>
          </div>

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-5 z-20 flex justify-center sm:top-6"
          >
            <div
              ref={upStampRef}
              className="swipe-overlay-layer inline-flex items-center gap-1.5 rounded-full border border-brass/45 bg-stamp-brass px-3.5 py-1.5 font-serif italic text-[15px] leading-none text-brass shadow-2xs whitespace-nowrap"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 16 16"
                fill="currentColor"
                className="h-3.5 w-3.5 shrink-0"
              >
                <path d="M8 1.5C8.55 5.4 9.6 6.45 14.5 8C9.6 9.55 8.55 10.6 8 14.5C7.45 10.6 6.4 9.55 1.5 8C6.4 6.45 7.45 5.4 8 1.5Z" />
              </svg>
              <span>Top Pick</span>
            </div>
          </div>
        </>
      )}

      {/* Top metadata row */}
      <div className="relative z-10 flex items-center justify-between px-7 pt-6 sm:px-9 sm:pt-7">
        <span className="text-[11px] font-medium tracking-[0.14em] text-ink-muted uppercase">
          {GENDER_LABEL[item.gender]}
        </span>
      </div>

      {/* Main editorial typography */}
      <div className="relative z-10 flex flex-1 flex-col justify-center px-7 pb-8 sm:px-9 sm:pb-10">
        <h2
          className={`font-serif leading-[1.06] font-normal tracking-[-0.02em] text-ink ${nameSizeClass}`}
        >
          {item.name}
        </h2>

        {cleanSurname && (
          <p className="mt-0.5 font-serif text-lg sm:text-xl font-normal text-ink-muted">
            {item.name} {cleanSurname}
          </p>
        )}

        <div className="mt-2">
          <PronounceButton
            item={item}
            variant="card"
            shortcutHint={isTop ? 'P' : undefined}
            tabIndex={isTop ? undefined : -1}
          />
        </div>

        <div aria-hidden="true" className="my-5 h-px w-8 bg-line-strong sm:my-6" />

        <div className="max-w-[260px] sm:max-w-[290px]">
          <p className="text-[11px] font-medium tracking-[0.04em] text-ink-muted">
            Meaning
          </p>
          <p className="mt-1 font-serif text-[18px] sm:text-[20px] leading-[1.35] font-normal text-ink/90">
            “{item.meaning}”
          </p>
        </div>

        <div className="mt-4">
          <p className="text-[11px] font-medium tracking-[0.04em] text-ink-muted">
            Origin
          </p>
          <p className="mt-0.5 text-[14px] sm:text-[15px] font-medium text-ink">
            {item.origin}
          </p>
        </div>
      </div>
    </div>
  );
});
