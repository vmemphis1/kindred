import { useSyncExternalStore } from 'react';
import type { BabyName } from '../types';
import { pronunciationAudioUrl, speakableText } from '../utils/speakable';

export type PronunciationStatus = 'idle' | 'loading' | 'playing';

// How long to wait for the AI voice before switching to the device's built-in voice.
const AI_VOICE_TIMEOUT_MS = 6000;
// After this many AI voice failures in a row, use the built-in voice for a while before trying again.
const AI_VOICE_MAX_FAILURES = 2;
const AI_VOICE_PAUSE_MS = 5 * 60 * 1000;
// Safety net so a button never stays stuck on "playing" if the browser never says the sound finished.
const PLAYING_WATCHDOG_MS = 10000;

let activeId: string | null = null;
let activeStatus: PronunciationStatus = 'idle';
const listeners = new Set<() => void>();

let player: HTMLAudioElement | null = null;
// Chrome can drop an utterance that nothing refers to before it finishes, so keep hold of it.
let utterance: SpeechSynthesisUtterance | null = null;
let requestId = 0;
let timer: number | undefined;
let aiFailures = 0;
let aiPausedUntil = 0;
let speechUnlocked = false;

function setStatus(id: string | null, status: PronunciationStatus) {
  const nextId = status === 'idle' ? null : id;
  if (nextId === activeId && status === activeStatus) return;
  activeId = nextId;
  activeStatus = status;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSpeech(): SpeechSynthesis | null {
  return typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
}

// Ask the browser to start loading its voices early, so the first fallback can pick a good one.
getSpeech()?.getVoices();

function pickVoice(speech: SpeechSynthesis): SpeechSynthesisVoice | null {
  const english = speech
    .getVoices()
    .filter((voice) => voice.lang.toLowerCase().replace('_', '-').startsWith('en'));
  if (english.length === 0) return null;

  const wanted = [navigator.language, 'en-AU', 'en-GB', 'en-US'].map((lang) => lang.toLowerCase());
  for (const lang of wanted) {
    const match = english.find((voice) => voice.lang.toLowerCase().replace('_', '-') === lang);
    if (match) return match;
  }
  return english[0];
}

// iOS only lets a page talk after it has spoken once during a tap, so say nothing once, during the first tap.
function unlockSpeech(speech: SpeechSynthesis | null) {
  if (speechUnlocked || !speech || typeof SpeechSynthesisUtterance === 'undefined') return;
  speechUnlocked = true;
  try {
    const silent = new SpeechSynthesisUtterance('');
    silent.volume = 0;
    speech.speak(silent);
  } catch {
    // The built-in voice is only a backup, so carry on without it.
  }
}

function speakWithDevice(item: BabyName, request: number) {
  const speech = getSpeech();
  if (!speech || typeof SpeechSynthesisUtterance === 'undefined') {
    setStatus(null, 'idle');
    return;
  }

  const next = new SpeechSynthesisUtterance(speakableText(item));
  const voice = pickVoice(speech);
  if (voice) {
    next.voice = voice;
    next.lang = voice.lang;
  } else {
    next.lang = navigator.language.toLowerCase().startsWith('en') ? navigator.language : 'en-US';
  }
  next.rate = 0.9;

  const finish = () => {
    if (request !== requestId) return;
    window.clearTimeout(timer);
    utterance = null;
    setStatus(null, 'idle');
  };
  next.onend = finish;
  next.onerror = finish;

  utterance = next;
  setStatus(item.id, 'playing');
  window.clearTimeout(timer);
  timer = window.setTimeout(finish, PLAYING_WATCHDOG_MS);
  speech.speak(next);
}

export function stopPronouncing(): void {
  requestId += 1;
  window.clearTimeout(timer);
  if (player) {
    player.pause();
    player.removeAttribute('src');
    player.load();
  }
  if (utterance || getSpeech()?.speaking) {
    getSpeech()?.cancel();
  }
  utterance = null;
  setStatus(null, 'idle');
}

/**
 * Says a name out loud. Plays the AI voice clip from the server and falls back to the
 * device's built-in voice when the clip cannot be played. Tapping the same name again stops it.
 * Call it straight from a tap or key press: phones only allow sound that starts from one.
 */
export function pronounce(item: BabyName): void {
  if (typeof window === 'undefined') return;

  if (activeId === item.id) {
    stopPronouncing();
    return;
  }

  stopPronouncing();
  const request = requestId;
  unlockSpeech(getSpeech());

  if (typeof Audio === 'undefined' || Date.now() < aiPausedUntil) {
    speakWithDevice(item, request);
    return;
  }

  const audio = player ?? (player = new Audio());
  let started = false;
  let gaveUp = false;

  const useDeviceVoice = () => {
    if (request !== requestId || started || gaveUp) return;
    gaveUp = true;
    window.clearTimeout(timer);
    aiFailures += 1;
    if (aiFailures >= AI_VOICE_MAX_FAILURES) {
      aiFailures = 0;
      aiPausedUntil = Date.now() + AI_VOICE_PAUSE_MS;
    }
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    speakWithDevice(item, request);
  };

  audio.onplaying = () => {
    if (request !== requestId) return;
    started = true;
    aiFailures = 0;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (request === requestId) setStatus(null, 'idle');
    }, PLAYING_WATCHDOG_MS);
    setStatus(item.id, 'playing');
  };
  audio.onended = () => {
    if (request !== requestId) return;
    window.clearTimeout(timer);
    setStatus(null, 'idle');
  };
  audio.onerror = () => {
    if (request !== requestId) return;
    if (started) {
      setStatus(null, 'idle');
      return;
    }
    useDeviceVoice();
  };

  setStatus(item.id, 'loading');
  timer = window.setTimeout(useDeviceVoice, AI_VOICE_TIMEOUT_MS);
  audio.src = pronunciationAudioUrl(item.id);
  audio.play().catch((error: unknown) => {
    // An AbortError only means a newer tap or a stop replaced this clip.
    if (error instanceof DOMException && error.name === 'AbortError') return;
    useDeviceVoice();
  });
}

/** Whether this name is currently loading, playing, or quiet. Only re-renders when that changes. */
export function usePronunciationStatus(id: string): PronunciationStatus {
  return useSyncExternalStore(
    subscribe,
    () => (activeId === id ? activeStatus : 'idle'),
    () => 'idle',
  );
}
