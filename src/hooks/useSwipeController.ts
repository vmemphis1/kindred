import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { BabyName } from '../types';

export type SwipeDirection = 'left' | 'right' | 'up';

type SwipeRail = 'horizontal' | 'up' | 'down-resist';

export interface CardDomHandles {
  root: HTMLDivElement;
  rightStamp: HTMLDivElement | null;
  leftStamp: HTMLDivElement | null;
  upStamp: HTMLDivElement | null;
}

export type ActionDockKey = SwipeDirection | 'undo';

export interface ActionButtonHandles {
  undo: HTMLDivElement | null;
  left: HTMLDivElement | null;
  up: HTMLDivElement | null;
  right: HTMLDivElement | null;
}

const LOCK_DEADZONE_PX = 6;
const SOFT_CAP_START = 0.72;
const UP_DRAG_RATIO = 0.78;
const UP_SOFT_CAP_START = 0.28;
const UP_SOFT_CAP_MAX = 0.45;
const DEFAULT_TRAVEL_X = 420;
const DEFAULT_TRAVEL_Y = 640;

// Critically-near damped spring for snapping back to center on incomplete drags
const SPRING_STIFFNESS = 420;
const SPRING_DAMPING = 36;

// Snappy, responsive timings (ms)
const PROGRAMMATIC_EXIT_MS = 300;
const UNDO_RETURN_MS = 320;
const REDUCED_MOTION_MS = 120;

interface PointerSample {
  x: number;
  y: number;
  t: number;
}

interface ActiveExit {
  card: BabyName;
  direction: SwipeDirection;
  rail: 'horizontal' | 'up';
  startP: number;
  targetP: number;
  startStamp: number;
  startResonance: number;
  initialSlope: number;
  startTime: number;
  durationMs: number;
  programmatic: boolean;
  reduced: boolean;
}

interface ActiveReturn {
  direction: SwipeDirection;
  rail: 'horizontal' | 'up';
  startP: number;
  startStamp: number;
  startTime: number;
  durationMs: number;
  fromRewind: boolean;
  reduced: boolean;
}

interface ActiveSpring {
  rail: SwipeRail;
  p: number;
  v: number;
  lastTime: number;
  resonanceDir: SwipeDirection | null;
}

type ControllerMode = 'idle' | 'dragging' | 'spring' | 'exiting' | 'returning';

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function easeOutQuart(t: number): number {
  const inv = 1 - t;
  return 1 - inv * inv * inv * inv;
}

/**
 * Monotonic cubic Hermite curve from 0 -> 1 with initial slope m0 in [0, 3] and final slope 0.
 * Matches release velocity seamlessly without stalling or overshooting.
 */
function hermiteEase(t: number, m0: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (m0 - 2) * t3 + (3 - 2 * m0) * t2 + m0 * t;
}

function softCapRail(rawP: number, start = SOFT_CAP_START, max = 1): number {
  const sign = Math.sign(rawP);
  const abs = Math.abs(rawP);
  if (abs <= start) return rawP;
  const excess = abs - start;
  const headroom = max - start;
  return sign * (start + headroom * (excess / (excess + headroom)));
}

/**
 * Pure axis-aligned translation poses — avoids full-viewport rotation/scaling so mobile
 * GPUs can perform fast hardware blits with zero per-frame text re-rasterization.
 */
function evaluateTranslation(
  rail: SwipeRail | null,
  p: number,
  travelX: number,
  travelY: number,
): { x: number; y: number } {
  if (!rail || Math.abs(p) < 0.0002) {
    return { x: 0, y: 0 };
  }
  if (rail === 'horizontal') {
    return { x: p * travelX, y: 0 };
  }
  if (rail === 'up') {
    return { x: 0, y: -Math.max(0, p) * travelY };
  }
  // 'down-resist': soft boundary since there is no downward swipe action
  return { x: 0, y: 14 * clamp(p, 0, 1) };
}

function computeDeckProgress(rail: SwipeRail | null, p: number): number {
  if (!rail || rail === 'down-resist') return 0;
  const t = Math.min(1, Math.abs(p) / 0.6);
  return 1 - (1 - t) * (1 - t);
}

function computeDragStamps(
  rail: SwipeRail | null,
  p: number,
  travelX: number,
  travelY: number,
): { right: number; left: number; up: number } {
  if (rail === 'horizontal') {
    const px = p * travelX;
    if (px > 18) return { right: clamp((px - 18) / 80, 0, 1), left: 0, up: 0 };
    if (px < -18) return { right: 0, left: clamp((-px - 18) / 80, 0, 1), up: 0 };
  } else if (rail === 'up') {
    const py = p * travelY;
    if (py > 14) return { right: 0, left: 0, up: clamp((py - 14) / 52, 0, 1) };
  }
  return { right: 0, left: 0, up: 0 };
}

function railForDirection(direction: SwipeDirection): 'horizontal' | 'up' {
  return direction === 'up' ? 'up' : 'horizontal';
}

function targetForDirection(direction: SwipeDirection): number {
  return direction === 'left' ? -1 : 1;
}

interface UseSwipeControllerOptions {
  visibleCards: BabyName[];
  canUndo: boolean;
  onSwipeComplete: (item: BabyName, direction: SwipeDirection) => void;
}

/**
 * Imperative, pure-translate3d swipe controller for full-bleed name profiles.
 * Applies drag transforms directly in pointermove (zero rAF input lag, zero React re-renders)
 * and uses lightweight rAF curves only for release glide, spring snap-back, and undo return.
 */
export function useSwipeController({
  visibleCards,
  canUndo,
  onSwipeComplete,
}: UseSwipeControllerOptions) {
  const [exitingCardId, setExitingCardId] = useState<string | null>(null);

  const visibleCardsRef = useRef(visibleCards);
  visibleCardsRef.current = visibleCards;

  const canUndoRef = useRef(canUndo);
  canUndoRef.current = canUndo;

  const onSwipeCompleteRef = useRef(onSwipeComplete);
  onSwipeCompleteRef.current = onSwipeComplete;

  const handlesMapRef = useRef<Map<string, CardDomHandles>>(new Map());
  const buttonHandlesRef = useRef<ActionButtonHandles>({
    undo: null,
    left: null,
    up: null,
    right: null,
  });

  const modeRef = useRef<ControllerMode>('idle');
  const railRef = useRef<SwipeRail | null>(null);
  const pRef = useRef(0);
  const stampsRef = useRef({ right: 0, left: 0, up: 0 });
  const resonanceRef = useRef<{ dir: SwipeDirection | null; value: number }>({
    dir: null,
    value: 0,
  });

  // Cached stage dimensions (measured once at gesture/animation start, never during pointermove)
  const metricsRef = useRef({
    width: 390,
    height: 680,
    travelX: DEFAULT_TRAVEL_X,
    travelY: DEFAULT_TRAVEL_Y,
    horizSoftCapStart: SOFT_CAP_START,
    horizSoftCapMax: 1,
    upSoftCapStart: UP_SOFT_CAP_START,
    upSoftCapMax: UP_SOFT_CAP_MAX,
  });

  const pointerIdRef = useRef<number | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; anchorX: number; anchorY: number }>({
    x: 0,
    y: 0,
    anchorX: 0,
    anchorY: 0,
  });
  const samplesRef = useRef<PointerSample[]>([]);

  const rafIdRef = useRef<number | null>(null);
  const exitStateRef = useRef<ActiveExit | null>(null);
  const returnStateRef = useRef<ActiveReturn | null>(null);
  const springStateRef = useRef<ActiveSpring | null>(null);
  const pendingReturnRef = useRef<{ cardId: string; direction: SwipeDirection } | null>(null);

  const cancelAnimation = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    exitStateRef.current = null;
    returnStateRef.current = null;
    springStateRef.current = null;
  }, []);

  const measureTopCard = useCallback(() => {
    const top = visibleCardsRef.current[0];
    if (!top) return;
    const handles = handlesMapRef.current.get(top.id);
    if (!handles) return;
    const w = handles.root.offsetWidth || 356;
    const h = handles.root.offsetHeight || 436;
    const stageW = handles.root.parentElement?.parentElement?.offsetWidth || w;
    const travelX = Math.min(680, Math.max(Math.round(w * 1.25), Math.round(stageW * 0.56)));
    const travelY = Math.min(620, Math.max(460, Math.round(h * 1.25)));
    const horizSoftCapStart = Math.min(SOFT_CAP_START, 360 / travelX);
    const horizSoftCapMax = Math.min(1, horizSoftCapStart + 0.28);
    const upSoftCapStart = Math.min(UP_SOFT_CAP_START, 140 / travelY);
    const upSoftCapMax = Math.min(UP_SOFT_CAP_MAX, 220 / travelY);
    metricsRef.current = {
      width: w,
      height: h,
      travelX,
      travelY,
      horizSoftCapStart,
      horizSoftCapMax,
      upSoftCapStart,
      upSoftCapMax,
    };
  }, []);

  const applyButtonResonance = useCallback((dir: SwipeDirection | null, value: number) => {
    resonanceRef.current = { dir, value };
    const buttons = buttonHandlesRef.current;
    const keys: ActionDockKey[] = ['undo', 'left', 'up', 'right'];
    const active = dir !== null && value > 0.01;
    for (const key of keys) {
      const el = buttons[key];
      if (!el) continue;
      if (!active) {
        if (el.style.transform) el.style.transform = '';
        if (el.style.opacity) el.style.opacity = '';
      } else if (dir === key) {
        const scale = 1 + 0.14 * value;
        el.style.transform = `translate3d(0, 0, 0) scale(${scale.toFixed(3)})`;
        el.style.opacity = '1';
      } else {
        const scale = 1 - 0.07 * value;
        const opacity = 1 - 0.52 * value;
        el.style.transform = `translate3d(0, 0, 0) scale(${scale.toFixed(3)})`;
        el.style.opacity = opacity.toFixed(2);
      }
    }
  }, []);

  const applyFrame = useCallback(
    (
      rail: SwipeRail | null,
      p: number,
      topOpacity: number,
      stamps: { right: number; left: number; up: number },
      deckProgress: number,
      buttonResonance?: { dir: SwipeDirection | null; value: number },
    ) => {
      railRef.current = rail;
      pRef.current = p;
      stampsRef.current = stamps;

      const cards = visibleCardsRef.current;
      const topCard = cards[0];
      const { travelX, travelY } = metricsRef.current;

      if (topCard) {
        const handles = handlesMapRef.current.get(topCard.id);
        if (handles) {
          const pos = evaluateTranslation(rail, p, travelX, travelY);
          const isRest = Math.abs(pos.x) < 0.05 && Math.abs(pos.y) < 0.05;

          handles.root.style.transform = isRest
            ? 'translate3d(0px, 0px, 0)'
            : `translate3d(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px, 0)`;

          const opStr = topOpacity >= 0.999 ? '1' : topOpacity <= 0.001 ? '0' : topOpacity.toFixed(2);
          if (handles.root.style.opacity !== opStr) {
            handles.root.style.opacity = opStr;
          }

          const applyStamp = (stampEl: HTMLDivElement | null, val: number) => {
            if (!stampEl) return;
            const clamped = val <= 0.005 ? 0 : val >= 0.995 ? 1 : val;
            const nextOp = clamped === 0 ? '0' : clamped === 1 ? '1' : clamped.toFixed(2);
            if (stampEl.style.opacity !== nextOp) {
              stampEl.style.opacity = nextOp;
            }
            if (clamped > 0) {
              const y = 6 * (1 - clamped);
              const s = 0.96 + 0.04 * clamped;
              stampEl.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0) scale(${s.toFixed(3)})`;
            } else if (stampEl.style.transform !== 'translate3d(0, 6px, 0) scale(0.96)') {
              stampEl.style.transform = 'translate3d(0, 6px, 0) scale(0.96)';
            }
          };

          applyStamp(handles.rightStamp, stamps.right);
          applyStamp(handles.leftStamp, stamps.left);
          applyStamp(handles.upStamp, stamps.up);
        }
      }

      // Emerging next card underneath: subtle 10px peek, pure translate3d + opacity
      const nextCard = cards[1];
      if (nextCard) {
        const backHandles = handlesMapRef.current.get(nextCard.id);
        if (backHandles) {
          const dp = clamp(deckProgress, 0, 1);
          const ty = 10 * (1 - dp);
          const op = 0.65 + 0.35 * dp;
          backHandles.root.style.transform =
            ty < 0.05 ? 'translate3d(0px, 0px, 0)' : `translate3d(0px, ${ty.toFixed(1)}px, 0)`;
          const nextOp = op >= 0.995 ? '1' : op.toFixed(2);
          if (backHandles.root.style.opacity !== nextOp) {
            backHandles.root.style.opacity = nextOp;
          }
        }
      }

      if (buttonResonance) {
        applyButtonResonance(buttonResonance.dir, buttonResonance.value);
      }
    },
    [applyButtonResonance],
  );

  const resetToRest = useCallback(() => {
    modeRef.current = 'idle';
    applyFrame(null, 0, 1, { right: 0, left: 0, up: 0 }, 0, { dir: null, value: 0 });
  }, [applyFrame]);

  const startExit = useCallback(
    (
      direction: SwipeDirection,
      opts?: { programmatic?: boolean; velocityPxPerMs?: number },
    ) => {
      const topCard = visibleCardsRef.current[0];
      if (!topCard || modeRef.current === 'exiting') return;

      cancelAnimation();
      measureTopCard();

      const programmatic = Boolean(opts?.programmatic);
      const reduced = prefersReducedMotion();
      const rail = railForDirection(direction);
      const targetP = targetForDirection(direction);
      const startP = programmatic ? 0 : pRef.current;
      const startStamp = stampsRef.current[direction];
      const startResonance = programmatic ? 0 : resonanceRef.current.value;

      const { travelX, travelY } = metricsRef.current;
      const travel = rail === 'horizontal' ? travelX : travelY;
      const remaining = Math.max(0.08, Math.abs(targetP - startP));

      let durationMs: number;
      let initialSlope: number;

      if (reduced) {
        durationMs = REDUCED_MOTION_MS;
        initialSlope = 1.0;
      } else if (programmatic) {
        durationMs = PROGRAMMATIC_EXIT_MS;
        initialSlope = 0.32;
      } else {
        const velPxPerMs = opts?.velocityPxPerMs ?? 0;
        const dirSign = rail === 'horizontal' ? targetP : -1;
        const speedRailPerSec = Math.max(0, (velPxPerMs * dirSign * 1000) / travel);
        const durationSec = clamp(
          remaining / clamp(2.6 + speedRailPerSec * 0.65, 2.6, 5.8),
          0.16,
          0.28,
        );
        durationMs = Math.round(durationSec * 1000);
        initialSlope = clamp((speedRailPerSec * durationSec) / remaining, 0.85, 2.5);
      }

      modeRef.current = 'exiting';
      // Only trigger a React render to enable Undo if Undo isn't already enabled
      if (!canUndoRef.current) {
        setExitingCardId(topCard.id);
      }

      exitStateRef.current = {
        card: topCard,
        direction,
        rail,
        startP,
        targetP,
        startStamp,
        startResonance,
        initialSlope,
        startTime: performance.now(),
        durationMs,
        programmatic,
        reduced,
      };

      const tick = (now: number) => {
        const st = exitStateRef.current;
        if (!st) return;

        const t = clamp((now - st.startTime) / st.durationMs, 0, 1);
        const eased = st.reduced ? t : hermiteEase(t, st.initialSlope);
        const curP = st.reduced
          ? st.startP + (st.targetP * 0.14 - st.startP) * eased
          : st.startP + (st.targetP - st.startP) * eased;

        // Stay fully opaque during initial glide, fade gently near the tail on wide viewports
        const curOpacity = st.reduced ? 1 - t : t > 0.62 ? 1 - (t - 0.62) / 0.38 : 1;

        const stampRampEnd = st.programmatic ? 0.24 : 0.28;
        const activeStamp = st.startStamp + (1 - st.startStamp) * smoothstep(0, stampRampEnd, t);
        const stamps = {
          right: st.direction === 'right' ? activeStamp : 0,
          left: st.direction === 'left' ? activeStamp : 0,
          up: st.direction === 'up' ? activeStamp : 0,
        };

        const deckProg = st.reduced ? eased : computeDeckProgress(st.rail, curP);
        const resDecay = st.startResonance * (1 - smoothstep(0, 0.4, t));

        applyFrame(st.rail, curP, curOpacity, stamps, deckProg, {
          dir: resDecay > 0.01 ? st.direction : null,
          value: resDecay,
        });

        if (t < 1) {
          rafIdRef.current = window.requestAnimationFrame(tick);
        } else {
          rafIdRef.current = null;
          exitStateRef.current = null;
          modeRef.current = 'idle';
          setExitingCardId(null);
          applyButtonResonance(null, 0);
          onSwipeCompleteRef.current(st.card, st.direction);
        }
      };

      rafIdRef.current = window.requestAnimationFrame(tick);
    },
    [applyButtonResonance, applyFrame, cancelAnimation, measureTopCard],
  );

  const startReturn = useCallback(
    (
      direction: SwipeDirection,
      opts: { fromRewind: boolean; startP: number; startStamp: number },
    ) => {
      cancelAnimation();
      measureTopCard();

      const reduced = prefersReducedMotion();
      const rail = railForDirection(direction);
      const startP = reduced && !opts.fromRewind ? targetForDirection(direction) * 0.14 : opts.startP;
      const distRatio = clamp(Math.abs(startP), 0.25, 1);
      const durationMs = reduced
        ? REDUCED_MOTION_MS
        : Math.round(UNDO_RETURN_MS * (opts.fromRewind ? 0.55 + 0.45 * distRatio : 1));

      modeRef.current = 'returning';
      returnStateRef.current = {
        direction,
        rail,
        startP,
        startStamp: opts.startStamp,
        startTime: performance.now(),
        durationMs,
        fromRewind: opts.fromRewind,
        reduced,
      };

      const initStamps = {
        right: direction === 'right' ? opts.startStamp : 0,
        left: direction === 'left' ? opts.startStamp : 0,
        up: direction === 'up' ? opts.startStamp : 0,
      };
      applyFrame(
        rail,
        startP,
        reduced ? 0 : 1,
        initStamps,
        reduced ? 1 : computeDeckProgress(rail, startP),
        { dir: null, value: 0 },
      );

      const tick = (now: number) => {
        const st = returnStateRef.current;
        if (!st) return;

        const t = clamp((now - st.startTime) / st.durationMs, 0, 1);
        const eased = st.reduced ? t : easeOutQuart(t);
        const curP = st.startP * (1 - eased);
        const curOpacity = st.reduced ? t : t < 0.25 ? t / 0.25 : 1;
        const curStamp = st.startStamp * (1 - smoothstep(st.fromRewind ? 0.05 : 0.22, 0.8, t));
        const stamps = {
          right: st.direction === 'right' ? curStamp : 0,
          left: st.direction === 'left' ? curStamp : 0,
          up: st.direction === 'up' ? curStamp : 0,
        };
        const deckProg = st.reduced ? 1 - eased : computeDeckProgress(st.rail, curP);

        applyFrame(st.rail, curP, curOpacity, stamps, deckProg);

        if (t < 1) {
          rafIdRef.current = window.requestAnimationFrame(tick);
        } else {
          rafIdRef.current = null;
          returnStateRef.current = null;
          resetToRest();
        }
      };

      rafIdRef.current = window.requestAnimationFrame(tick);
    },
    [applyFrame, cancelAnimation, measureTopCard, resetToRest],
  );

  const startSpringBack = useCallback(
    (rail: SwipeRail, initialVelocityRailPerSec: number) => {
      cancelAnimation();

      if (prefersReducedMotion()) {
        resetToRest();
        return;
      }

      modeRef.current = 'spring';
      springStateRef.current = {
        rail,
        p: pRef.current,
        v: clamp(initialVelocityRailPerSec, -5, 5),
        lastTime: performance.now(),
        resonanceDir: resonanceRef.current.dir,
      };

      const tick = (now: number) => {
        const sp = springStateRef.current;
        if (!sp) return;

        const rawDt = Math.min(0.032, Math.max(0.001, (now - sp.lastTime) / 1000));
        sp.lastTime = now;

        const steps = rawDt > 0.012 ? 2 : 1;
        const dt = rawDt / steps;
        for (let s = 0; s < steps; s++) {
          const force = -SPRING_STIFFNESS * sp.p - SPRING_DAMPING * sp.v;
          sp.v += force * dt;
          sp.p += sp.v * dt;

          if ((sp.rail === 'up' || sp.rail === 'down-resist') && sp.p < 0) {
            sp.p = 0;
            sp.v = 0;
            break;
          }
        }

        const settled = Math.abs(sp.p) < 0.0008 && Math.abs(sp.v) < 0.015;
        if (settled) {
          rafIdRef.current = null;
          springStateRef.current = null;
          resetToRest();
          return;
        }

        const { travelX, travelY } = metricsRef.current;
        const stamps = computeDragStamps(sp.rail, sp.p, travelX, travelY);
        const deckProg = computeDeckProgress(sp.rail, sp.p);
        const resVal =
          sp.resonanceDir === 'right'
            ? stamps.right
            : sp.resonanceDir === 'left'
              ? stamps.left
              : sp.resonanceDir === 'up'
                ? stamps.up
                : 0;

        applyFrame(sp.rail, sp.p, 1, stamps, deckProg, {
          dir: resVal > 0.01 ? sp.resonanceDir : null,
          value: resVal,
        });

        rafIdRef.current = window.requestAnimationFrame(tick);
      };

      rafIdRef.current = window.requestAnimationFrame(tick);
    },
    [applyFrame, cancelAnimation, resetToRest],
  );

  // Computes and applies locked-rail translation immediately inside pointermove (0-frame input lag)
  const applyDragCoords = useCallback(
    (x: number, y: number) => {
      const start = dragStartRef.current;
      const rawDx = x - start.x;
      const rawDy = y - start.y;
      const {
        travelX,
        travelY,
        horizSoftCapStart,
        horizSoftCapMax,
        upSoftCapStart,
        upSoftCapMax,
      } = metricsRef.current;

      let rail = railRef.current;

      if (rail === null) {
        const dist = Math.hypot(rawDx, rawDy);
        if (dist >= LOCK_DEADZONE_PX) {
          if (rawDy < 0 && -rawDy > Math.abs(rawDx) * 1.25) {
            rail = 'up';
            start.anchorX = start.x;
            start.anchorY = start.y - LOCK_DEADZONE_PX;
          } else if (rawDy > 0 && rawDy > Math.abs(rawDx) * 2.2) {
            rail = 'down-resist';
            start.anchorX = start.x;
            start.anchorY = start.y + LOCK_DEADZONE_PX;
          } else {
            rail = 'horizontal';
            start.anchorX = start.x + Math.sign(rawDx || 1) * LOCK_DEADZONE_PX;
            start.anchorY = start.y;
          }
        }
      } else if (rail === 'up') {
        const dyFromAnchor = y - start.anchorY;
        if (dyFromAnchor >= 4) {
          rail = null;
          start.x = x;
          start.y = y;
          start.anchorX = x;
          start.anchorY = y;
        }
      } else if (rail === 'down-resist') {
        const dyFromAnchor = y - start.anchorY;
        if (dyFromAnchor <= -4) {
          rail = null;
          start.x = x;
          start.y = y;
          start.anchorX = x;
          start.anchorY = y;
        } else if (Math.abs(rawDx) > 16 && Math.abs(rawDx) > Math.abs(rawDy) * 0.75) {
          rail = 'horizontal';
          start.anchorX = start.x + Math.sign(rawDx) * LOCK_DEADZONE_PX;
          start.anchorY = y;
        }
      }

      let p = 0;
      if (rail === 'horizontal') {
        const dx = x - start.anchorX;
        p = softCapRail(dx / travelX, horizSoftCapStart, horizSoftCapMax);
      } else if (rail === 'up') {
        const upDist = Math.max(0, start.anchorY - y);
        p = softCapRail((upDist * UP_DRAG_RATIO) / travelY, upSoftCapStart, upSoftCapMax);
      } else if (rail === 'down-resist') {
        const downDist = Math.max(0, y - start.anchorY);
        p = downDist / (downDist + 65);
      }

      const stamps = computeDragStamps(rail, p, travelX, travelY);
      const deckProg = computeDeckProgress(rail, p);
      const resDir: SwipeDirection | null =
        stamps.right > 0 ? 'right' : stamps.left > 0 ? 'left' : stamps.up > 0 ? 'up' : null;
      const resVal = resDir ? stamps[resDir] : 0;

      applyFrame(rail, p, 1, stamps, deckProg, { dir: resDir, value: resVal });
    },
    [applyFrame],
  );

  const handlePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if ((e.target as HTMLElement).closest('button')) return;
      if (pointerIdRef.current !== null) return;
      if (modeRef.current === 'exiting') return;
      if (modeRef.current === 'returning' && Math.abs(pRef.current) > 0.45) return;

      measureTopCard();

      const { travelX, travelY, horizSoftCapStart, upSoftCapStart } = metricsRef.current;
      const curRail = railRef.current;
      const curP = pRef.current;

      let initialRail: SwipeRail | null = null;
      let anchorX = e.clientX;
      let anchorY = e.clientY;
      if ((modeRef.current === 'spring' || modeRef.current === 'returning') && curRail) {
        if (curRail === 'horizontal' && Math.abs(curP) > 0.01 && Math.abs(curP) <= horizSoftCapStart) {
          initialRail = 'horizontal';
          anchorX = e.clientX - curP * travelX;
        } else if (curRail === 'up' && curP > 0.01 && curP <= upSoftCapStart) {
          initialRail = 'up';
          anchorY = e.clientY + (curP * travelY) / UP_DRAG_RATIO;
        }
      }

      cancelAnimation();
      modeRef.current = 'dragging';
      railRef.current = initialRail;
      pointerIdRef.current = e.pointerId;

      const now = performance.now();
      dragStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        anchorX,
        anchorY,
      };
      samplesRef.current = [{ x: e.clientX, y: e.clientY, t: now }];

      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic pointer events may not support capture
      }
    },
    [cancelAnimation, measureTopCard],
  );

  const handlePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (modeRef.current !== 'dragging' || e.pointerId !== pointerIdRef.current) return;

      const now = performance.now();
      const samples = samplesRef.current;
      samples.push({ x: e.clientX, y: e.clientY, t: now });
      while (samples.length > 2 && now - samples[0].t > 85) {
        samples.shift();
      }

      applyDragCoords(e.clientX, e.clientY);
    },
    [applyDragCoords],
  );

  const finishDrag = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
      if (modeRef.current !== 'dragging' || e.pointerId !== pointerIdRef.current) return;

      pointerIdRef.current = null;
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          // Ignore if already released
        }
      }

      applyDragCoords(e.clientX, e.clientY);

      const now = performance.now();
      const samples = samplesRef.current;
      let vx = 0;
      let vy = 0;
      const lastSample = samples[samples.length - 1];
      if (lastSample && now - lastSample.t <= 70) {
        const oldest = samples[0];
        const dt = Math.max(12, now - oldest.t);
        vx = (e.clientX - oldest.x) / dt;
        vy = (e.clientY - oldest.y) / dt;
      }
      samplesRef.current = [];

      const rail = railRef.current;
      const p = pRef.current;
      const { width, height, travelX, travelY } = metricsRef.current;

      if (cancelled || !rail || rail === 'down-resist') {
        if (rail && Math.abs(p) > 0.001) {
          startSpringBack(rail, 0);
        } else {
          resetToRest();
        }
        return;
      }

      if (rail === 'horizontal') {
        const dx = p * travelX;
        const distThreshold = Math.min(96, width * 0.25);
        const flickRight = dx > 38 && vx > 0.4;
        const flickLeft = dx < -38 && vx < -0.4;
        const commitRight = (dx >= distThreshold && vx > -0.35) || flickRight;
        const commitLeft = (dx <= -distThreshold && vx < 0.35) || flickLeft;

        if (commitRight) {
          startExit('right', { velocityPxPerMs: vx });
        } else if (commitLeft) {
          startExit('left', { velocityPxPerMs: vx });
        } else {
          startSpringBack('horizontal', (vx * 1000) / travelX);
        }
        return;
      }

      const rawUpDist = Math.max(0, dragStartRef.current.anchorY - e.clientY);
      const upThreshold = Math.min(92, height * 0.2);
      const flickUp = rawUpDist > 36 && vy < -0.42;
      const commitUp = (rawUpDist >= upThreshold && vy < 0.35) || flickUp;

      if (commitUp) {
        startExit('up', { velocityPxPerMs: vy });
      } else {
        startSpringBack('up', (-vy * UP_DRAG_RATIO * 1000) / travelY);
      }
    },
    [applyDragCoords, resetToRest, startExit, startSpringBack],
  );

  const handlePointerUp = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => finishDrag(e, false),
    [finishDrag],
  );

  const handlePointerCancel = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => finishDrag(e, true),
    [finishDrag],
  );

  const triggerSwipe = useCallback(
    (direction: SwipeDirection) => {
      if (modeRef.current === 'exiting' || modeRef.current === 'dragging') return;
      startExit(direction, { programmatic: true });
    },
    [startExit],
  );

  const rewindExit = useCallback((): boolean => {
    const active = exitStateRef.current;
    if (!active) return false;

    const dir = active.direction;
    const curP = pRef.current;
    const curStamp = stampsRef.current[dir];

    setExitingCardId(null);
    startReturn(dir, {
      fromRewind: true,
      startP: curP,
      startStamp: curStamp,
    });
    return true;
  }, [startReturn]);

  const queueUndoReturn = useCallback((cardId: string, direction: SwipeDirection) => {
    pendingReturnRef.current = { cardId, direction };
  }, []);

  const registerCard = useCallback((id: string, handles: CardDomHandles | null) => {
    if (handles) {
      handlesMapRef.current.set(id, handles);
    } else {
      handlesMapRef.current.delete(id);
    }
  }, []);

  const setActionButtonRef = useCallback(
    (key: ActionDockKey) => (el: HTMLDivElement | null) => {
      buttonHandlesRef.current[key] = el;
    },
    [],
  );

  const visibleDeckKey = visibleCards.map((c) => c.id).join('|');
  useLayoutEffect(() => {
    pointerIdRef.current = null;
    cancelAnimation();
    setExitingCardId(null);

    const topCard = visibleCardsRef.current[0];
    if (!topCard) {
      modeRef.current = 'idle';
      applyButtonResonance(null, 0);
      return;
    }

    const pending = pendingReturnRef.current;
    pendingReturnRef.current = null;

    if (pending && pending.cardId === topCard.id) {
      startReturn(pending.direction, {
        fromRewind: false,
        startP: targetForDirection(pending.direction),
        startStamp: 1,
      });
    } else {
      resetToRest();
    }
  }, [visibleDeckKey, applyButtonResonance, cancelAnimation, resetToRest, startReturn]);

  useEffect(() => cancelAnimation, [cancelAnimation]);

  const topCardPointerHandlers = useMemo(
    () => ({
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: handlePointerUp,
      onPointerCancel: handlePointerCancel,
      onLostPointerCapture: handlePointerCancel,
    }),
    [handlePointerDown, handlePointerMove, handlePointerUp, handlePointerCancel],
  );

  return {
    exitingCardId,
    registerCard,
    setActionButtonRef,
    triggerSwipe,
    rewindExit,
    queueUndoReturn,
    topCardPointerHandlers,
  };
}
