import { memo, useLayoutEffect, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { Heart, Star, X } from 'lucide-react';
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

      {/* Compositor-promoted decision stamps */}
      {isTop && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-5 top-5 z-20 flex items-center justify-between"
          >
            <div className="-rotate-6">
              <div
                ref={rightStampRef}
                className="swipe-overlay-layer inline-flex items-center gap-1.5 rounded-full bg-sage-fill px-3.5 py-1.5 text-[11px] font-semibold tracking-[0.1em] text-on-accent uppercase"
              >
                <Heart className="h-3.5 w-3.5 fill-current" />
                Shortlist
              </div>
            </div>

            <div className="rotate-6">
              <div
                ref={leftStampRef}
                className="swipe-overlay-layer inline-flex items-center gap-1 rounded-full bg-rose px-3.5 py-1.5 text-[11px] font-semibold tracking-[0.1em] text-on-accent uppercase"
              >
                <X className="h-3.5 w-3.5 stroke-[2.6]" />
                Pass
              </div>
            </div>
          </div>

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-5 z-20 flex justify-center"
          >
            <div
              ref={upStampRef}
              className="swipe-overlay-layer inline-flex items-center gap-1.5 rounded-full bg-brass px-3.5 py-1.5 text-[11px] font-semibold tracking-[0.1em] text-on-accent uppercase whitespace-nowrap"
            >
              <Star className="h-3.5 w-3.5 fill-current" />
              Top Pick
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
