import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { BabyName } from '../types';

export type SwipeDirection = 'left' | 'right' | 'up';

type SwipeRail = 'horizontal' | 'up' | 'down-resist';

export interface CardDomHandles {
  root: HTMLDivElement;
  monogram: HTMLDivElement | null;
  rightTint: HTMLDivElement | null;
  leftTint: HTMLDivElement | null;
  upTint: HTMLDivElement | null;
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

// Emerging full-bleed sheet layers: active foreground sheet, next emerging sheet, hidden pre-warmed sheet
export const STACK_LAYERS = [
  { scale: 1, y: 0, opacity: 1 },
  { scale: 0.945, y: 16, opacity: 0.52 },
  { scale: 0.945, y: 16, opacity: 0 },
] as const;

const LOCK_DEADZONE_PX = 7;
const SOFT_CAP_START = 0.62;
const UP_DRAG_RATIO = 0.72;
const UP_SOFT_CAP_START = 0.24;
const UP_SOFT_CAP_MAX = 0.42;
const DEFAULT_TRAVEL_X = 430;
const DEFAULT_TRAVEL_Y = 580;
const DEFAULT_MAX_ROTATE = 5.5;

// Critically-near damped spring for snapping back to center on incomplete drags
const SPRING_STIFFNESS = 380;
const SPRING_DAMPING = 34;

// Programmatic swipe & undo return timings (ms)
const PROGRAMMATIC_EXIT_MS = 350;
const UNDO_RETURN_MS = 400;
const REDUCED_MOTION_MS = 140;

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
  startOpacity: number;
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
  startOpacity: number;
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
  startResonance: number;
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
 * Matches release velocity smoothly on flicks without ever overshooting or reversing.
 */
function hermiteEase(t: number, m0: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (m0 - 2) * t3 + (3 - 2 * m0) * t2 + m0 * t;
}

/**
 * C1-continuous soft cap so dragging tracks 1:1 through the commit zone, then eases
 * asymptotically toward the rail endpoint instead of letting the card fly off-screen.
 */
function softCapRail(rawP: number, start = SOFT_CAP_START, max = 1): number {
  const sign = Math.sign(rawP);
  const abs = Math.abs(rawP);
  if (abs <= start) return rawP;
  const excess = abs - start;
  const headroom = max - start;
  return sign * (start + headroom * (excess / (excess + headroom)));
}

function evaluatePose(
  rail: SwipeRail | null,
  p: number,
  travelX: number,
  travelY: number,
  maxRotate: number,
): { x: number; y: number; rotate: number; scale: number } {
  if (!rail || Math.abs(p) < 0.0002) {
    return { x: 0, y: 0, rotate: 0, scale: 1 };
  }

  if (rail === 'horizontal') {
    const a = Math.abs(p);
    return {
      x: p * travelX,
      y: 22 * a * a,
      rotate: p * maxRotate,
      scale: 1 - 0.02 * a * a,
    };
  }

  if (rail === 'up') {
    const a = Math.max(0, p);
    return {
      x: 0,
      y: -a * travelY,
      rotate: 0,
      scale: 1 - 0.025 * a * a,
    };
  }

  // 'down-resist': gentle rubber-band boundary since there is no downward swipe action
  const r = clamp(p, 0, 1);
  return {
    x: 0,
    y: 14 * r,
    rotate: 0,
    scale: 1 - 0.01 * r,
  };
}

function computeDeckProgress(rail: SwipeRail | null, p: number): number {
  if (!rail || rail === 'down-resist') return 0;
  const t = Math.min(1, Math.abs(p) / 0.65);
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
    if (px > 18) return { right: clamp((px - 18) / 82, 0, 1), left: 0, up: 0 };
    if (px < -18) return { right: 0, left: clamp((-px - 18) / 82, 0, 1), up: 0 };
  } else if (rail === 'up') {
    const py = p * travelY;
    if (py > 14) return { right: 0, left: 0, up: clamp((py - 14) / 48, 0, 1) };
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
  onSwipeComplete: (item: BabyName, direction: SwipeDirection) => void;
}

/**
 * Drives the entire swipe deck imperatively on requestAnimationFrame with zero React
 * re-renders during drag, snap-back, exit, and undo return. Locks gestures onto clean
 * horizontal arc and vertical lift rails so cards move smoothly instead of flying freely.
 */
export function useSwipeController({
  visibleCards,
  onSwipeComplete,
}: UseSwipeControllerOptions) {
  const [exitingCardId, setExitingCardId] = useState<string | null>(null);

  const visibleCardsRef = useRef(visibleCards);
  visibleCardsRef.current = visibleCards;

  const onSwipeCompleteRef = useRef(onSwipeComplete);
  onSwipeCompleteRef.current = onSwipeComplete;

  const handlesMapRef = useRef<Map<string, CardDomHandles>>(new Map());
  const buttonHandlesRef = useRef<ActionButtonHandles>({
    undo: null,
    left: null,
    up: null,
    right: null,
  });

  // Live animation state kept strictly in refs so pointermove & rAF never re-render React
  const modeRef = useRef<ControllerMode>('idle');
  const railRef = useRef<SwipeRail | null>(null);
  const pRef = useRef(0);
  const opacityRef = useRef(1);
  const stampsRef = useRef({ right: 0, left: 0, up: 0 });
  const resonanceRef = useRef<{ dir: SwipeDirection | null; value: number }>({
    dir: null,
    value: 0,
  });

  // Cached stage dimensions (read once at gesture/animation start, never during pointermove/rAF)
  const metricsRef = useRef({
    width: 390,
    height: 680,
    travelX: DEFAULT_TRAVEL_X,
    travelY: DEFAULT_TRAVEL_Y,
    maxRotate: DEFAULT_MAX_ROTATE,
    horizSoftCapStart: SOFT_CAP_START,
    horizSoftCapMax: 1,
    upSoftCapStart: UP_SOFT_CAP_START,
    upSoftCapMax: UP_SOFT_CAP_MAX,
  });

  // Active pointer drag bookkeeping
  const pointerIdRef = useRef<number | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; anchorX: number; anchorY: number }>({
    x: 0,
    y: 0,
    anchorX: 0,
    anchorY: 0,
  });
  const latestPointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const samplesRef = useRef<PointerSample[]>([]);

  // Active rAF handles and state machines
  const rafIdRef = useRef<number | null>(null);
  const dragRafPendingRef = useRef(false);
  const exitStateRef = useRef<ActiveExit | null>(null);
  const returnStateRef = useRef<ActiveReturn | null>(null);
  const springStateRef = useRef<ActiveSpring | null>(null);
  const pendingReturnRef = useRef<{ cardId: string; direction: SwipeDirection } | null>(null);

  const cancelAnimation = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    dragRafPendingRef.current = false;
    exitStateRef.current = null;
    returnStateRef.current = null;
    springStateRef.current = null;
  }, []);

  const measureTopCard = useCallback(() => {
    const top = visibleCardsRef.current[0];
    if (!top) return;
    const handles = handlesMapRef.current.get(top.id);
    if (!handles) return;
    const w = handles.root.offsetWidth || 390;
    const h = handles.root.offsetHeight || 680;
    const travelX = Math.max(400, Math.round(w * 1.04));
    const travelY = Math.max(460, Math.round(h * 1.02));
    const horizSoftCapStart = Math.min(SOFT_CAP_START, 340 / travelX);
    const horizSoftCapMax = Math.min(1, horizSoftCapStart + 0.34);
    const upSoftCapStart = Math.min(UP_SOFT_CAP_START, 120 / travelY);
    const upSoftCapMax = Math.min(UP_SOFT_CAP_MAX, 210 / travelY);
    metricsRef.current = {
      width: w,
      height: h,
      travelX,
      travelY,
      maxRotate: clamp(2400 / w, 2.5, DEFAULT_MAX_ROTATE),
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
        const scale = 1 + 0.15 * value;
        el.style.transform = `translate3d(0, 0, 0) scale(${scale.toFixed(4)})`;
        el.style.opacity = '1';
      } else {
        const scale = 1 - 0.08 * value;
        const opacity = 1 - 0.55 * value;
        el.style.transform = `translate3d(0, 0, 0) scale(${scale.toFixed(4)})`;
        el.style.opacity = opacity.toFixed(3);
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
      opacityRef.current = topOpacity;
      stampsRef.current = stamps;

      const cards = visibleCardsRef.current;
      const topCard = cards[0];
      const { travelX, travelY, maxRotate } = metricsRef.current;

      if (topCard) {
        const handles = handlesMapRef.current.get(topCard.id);
        if (handles) {
          const pose = evaluatePose(rail, p, travelX, travelY, maxRotate);
          const isRest =
            Math.abs(pose.x) < 0.01 &&
            Math.abs(pose.y) < 0.01 &&
            Math.abs(pose.rotate) < 0.005 &&
            Math.abs(pose.scale - 1) < 0.0005;

          handles.root.style.transform = isRest
            ? 'translate3d(0px, 0px, 0)'
            : `translate3d(${pose.x.toFixed(2)}px, ${pose.y.toFixed(2)}px, 0) rotate(${pose.rotate.toFixed(3)}deg) scale(${pose.scale.toFixed(4)})`;
          handles.root.style.opacity = topOpacity >= 0.999 ? '1' : topOpacity <= 0.001 ? '0' : topOpacity.toFixed(3);

          // Subtle background monogram parallax adds physical depth while gliding
          if (handles.monogram) {
            handles.monogram.style.transform = isRest
              ? 'translate3d(0px, 0px, 0)'
              : `translate3d(${(-pose.x * 0.16).toFixed(2)}px, ${(-pose.y * 0.1).toFixed(2)}px, 0)`;
          }

          const applyOverlay = (
            tintEl: HTMLDivElement | null,
            stampEl: HTMLDivElement | null,
            val: number,
          ) => {
            const clamped = val <= 0.002 ? 0 : val >= 0.998 ? 1 : val;
            const opStr = clamped === 0 ? '0' : clamped === 1 ? '1' : clamped.toFixed(3);
            if (tintEl && tintEl.style.opacity !== opStr) {
              tintEl.style.opacity = opStr;
            }
            if (stampEl) {
              if (stampEl.style.opacity !== opStr) {
                stampEl.style.opacity = opStr;
              }
              if (clamped > 0) {
                const s = 0.86 + 0.14 * clamped;
                stampEl.style.transform = `translate3d(0, 0, 0) scale(${s.toFixed(4)})`;
              } else if (stampEl.style.transform !== 'translate3d(0, 0, 0) scale(0.86)') {
                stampEl.style.transform = 'translate3d(0, 0, 0) scale(0.86)';
              }
            }
          };

          applyOverlay(handles.rightTint, handles.rightStamp, stamps.right);
          applyOverlay(handles.leftTint, handles.leftStamp, stamps.left);
          applyOverlay(handles.upTint, handles.upStamp, stamps.up);
        }
      }

      // Interpolate underlying cards in exact frame-by-frame lockstep with the top card
      const dp = clamp(deckProgress, 0, 1);
      for (let i = 1; i < cards.length; i++) {
        const backHandles = handlesMapRef.current.get(cards[i].id);
        if (!backHandles) continue;
        const layerIdx = Math.min(i, STACK_LAYERS.length - 1);
        const from = STACK_LAYERS[layerIdx];
        const to = STACK_LAYERS[layerIdx - 1];
        const scale = from.scale + (to.scale - from.scale) * dp;
        const ty = from.y + (to.y - from.y) * dp;
        const op = from.opacity + (to.opacity - from.opacity) * dp;

        backHandles.root.style.transform = `translate3d(0px, ${ty.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
        backHandles.root.style.opacity = op <= 0.001 ? '0' : op >= 0.999 ? '1' : op.toFixed(3);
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

  // Starts the velocity-aware rail exit flight (used for both manual drag release & buttons/keys)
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
      const startOpacity = opacityRef.current;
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
        initialSlope = 0.28;
      } else {
        const velPxPerMs = opts?.velocityPxPerMs ?? 0;
        // Signed velocity along the exit direction in normalized rail units per second
        const dirSign = rail === 'horizontal' ? targetP : -1;
        const speedRailPerSec = Math.max(0, (velPxPerMs * dirSign * 1000) / travel);
        const durationSec = clamp(
          remaining / clamp(2.15 + speedRailPerSec * 0.55, 2.15, 4.9),
          0.19,
          0.34,
        );
        durationMs = Math.round(durationSec * 1000);
        // Hermite initial slope in [0.75, 2.5] preserves brisk flick momentum monotonically
        initialSlope = clamp((speedRailPerSec * durationSec) / remaining, 0.75, 2.5);
      }

      modeRef.current = 'exiting';
      setExitingCardId(topCard.id);

      exitStateRef.current = {
        card: topCard,
        direction,
        rail,
        startP,
        targetP,
        startOpacity,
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
          ? st.startP + (st.targetP * 0.16 - st.startP) * eased
          : st.startP + (st.targetP - st.startP) * eased;

        // Hold solid as the full-bleed sheet peels across the viewport, then fade cleanly at the edge
        const fadeStart = st.reduced ? 0 : st.programmatic ? 0.54 : 0.46;
        const curOpacity = st.startOpacity * (1 - smoothstep(fadeStart, 0.98, t));

        const stampRampEnd = st.programmatic ? 0.26 : 0.3;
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

  // Starts the smooth return flight along the canonical rail (undo or mid-exit rewind)
  const startReturn = useCallback(
    (
      direction: SwipeDirection,
      opts: { fromRewind: boolean; startP: number; startOpacity: number; startStamp: number },
    ) => {
      cancelAnimation();
      measureTopCard();

      const reduced = prefersReducedMotion();
      const rail = railForDirection(direction);
      const startP = reduced && !opts.fromRewind ? targetForDirection(direction) * 0.16 : opts.startP;
      const distRatio = clamp(Math.abs(startP), 0.25, 1);
      const durationMs = reduced
        ? REDUCED_MOTION_MS
        : Math.round(UNDO_RETURN_MS * (opts.fromRewind ? 0.55 + 0.45 * distRatio : 1));

      modeRef.current = 'returning';
      returnStateRef.current = {
        direction,
        rail,
        startP,
        startOpacity: opts.startOpacity,
        startStamp: opts.startStamp,
        startTime: performance.now(),
        durationMs,
        fromRewind: opts.fromRewind,
        reduced,
      };

      // Paint initial frame synchronously so restored cards never flash at center
      const initStamps = {
        right: direction === 'right' ? opts.startStamp : 0,
        left: direction === 'left' ? opts.startStamp : 0,
        up: direction === 'up' ? opts.startStamp : 0,
      };
      applyFrame(
        rail,
        startP,
        opts.startOpacity,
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
        const curOpacity =
          st.startOpacity + (1 - st.startOpacity) * smoothstep(0, st.fromRewind ? 0.45 : 0.4, t);
        const curStamp = st.startStamp * (1 - smoothstep(st.fromRewind ? 0.05 : 0.24, 0.82, t));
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

  // Damped spring snap-back when a drag is released below commit threshold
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
        startResonance: resonanceRef.current.value,
      };

      const tick = (now: number) => {
        const sp = springStateRef.current;
        if (!sp) return;

        // Clamp and substep dt so spring physics stay identical at 60Hz, 120Hz, and after tab switches
        const rawDt = Math.min(0.032, Math.max(0.001, (now - sp.lastTime) / 1000));
        sp.lastTime = now;

        const steps = rawDt > 0.012 ? 2 : 1;
        const dt = rawDt / steps;
        for (let s = 0; s < steps; s++) {
          const force = -SPRING_STIFFNESS * sp.p - SPRING_DAMPING * sp.v;
          sp.v += force * dt;
          sp.p += sp.v * dt;

          // Keep one-sided rails from crossing past zero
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

  // Evaluates the locked rail pose from latest pointer coords (coalesced to one write per rAF)
  const updateDragFrame = useCallback(() => {
    dragRafPendingRef.current = false;
    if (modeRef.current !== 'dragging') return;

    const { x, y } = latestPointerRef.current;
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

    // Commit to a directional rail once past the small touch deadzone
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
      // If the user pulls back down to origin, unlock so they can switch to left/right smoothly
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
  }, [applyFrame]);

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

      // Interrupt any active snap-back or late undo return seamlessly from its current pose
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
      latestPointerRef.current = { x: e.clientX, y: e.clientY };
      samplesRef.current = [{ x: e.clientX, y: e.clientY, t: now }];

      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic pointer events may not support capture
      }

      if (opacityRef.current < 1) {
        const stamps = computeDragStamps(initialRail, pRef.current, travelX, travelY);
        applyFrame(initialRail, pRef.current, 1, stamps, computeDeckProgress(initialRail, pRef.current));
      }
    },
    [applyFrame, cancelAnimation, measureTopCard],
  );

  const handlePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (modeRef.current !== 'dragging' || e.pointerId !== pointerIdRef.current) return;

      const now = performance.now();
      latestPointerRef.current.x = e.clientX;
      latestPointerRef.current.y = e.clientY;

      const samples = samplesRef.current;
      samples.push({ x: e.clientX, y: e.clientY, t: now });
      while (samples.length > 2 && now - samples[0].t > 85) {
        samples.shift();
      }

      if (!dragRafPendingRef.current) {
        dragRafPendingRef.current = true;
        rafIdRef.current = window.requestAnimationFrame(updateDragFrame);
      }
    },
    [updateDragFrame],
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

      // Sync latest pointer coordinate in case pointerup arrived before the queued rAF
      latestPointerRef.current.x = e.clientX;
      latestPointerRef.current.y = e.clientY;
      if (dragRafPendingRef.current) {
        if (rafIdRef.current !== null) {
          window.cancelAnimationFrame(rafIdRef.current);
          rafIdRef.current = null;
        }
        updateDragFrame();
      }

      const now = performance.now();
      const samples = samplesRef.current;
      let vx = 0;
      let vy = 0;
      const lastSample = samples[samples.length - 1];
      // Treat release velocity as zero if pointer paused for >70ms before lifting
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
        const distThreshold = Math.min(100, width * 0.27);
        const flickRight = dx > 40 && vx > 0.42;
        const flickLeft = dx < -40 && vx < -0.42;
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

      // rail === 'up'
      const rawUpDist = Math.max(0, dragStartRef.current.anchorY - e.clientY);
      const upThreshold = Math.min(94, height * 0.21);
      const flickUp = rawUpDist > 38 && vy < -0.45;
      const commitUp = (rawUpDist >= upThreshold && vy < 0.35) || flickUp;

      if (commitUp) {
        startExit('up', { velocityPxPerMs: vy });
      } else {
        startSpringBack('up', (-vy * UP_DRAG_RATIO * 1000) / travelY);
      }
    },
    [resetToRest, startExit, startSpringBack, updateDragFrame],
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
    const curOpacity = opacityRef.current;
    const curStamp = stampsRef.current[dir];

    setExitingCardId(null);
    startReturn(dir, {
      fromRewind: true,
      startP: curP,
      startOpacity: curOpacity,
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

  // Synchronously position cards before browser paint whenever the visible deck composition changes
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
        startOpacity: 0,
        startStamp: 1,
      });
    } else {
      resetToRest();
    }
  }, [visibleDeckKey, applyButtonResonance, cancelAnimation, resetToRest, startReturn]);

  // Clean up any running rAF on unmount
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
