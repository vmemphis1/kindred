import { ALL_NAMES, NAMES_BY_ID } from '../src/data/names';
import type { BabyName } from '../src/types';
import { PRONUNCIATION_AUDIO_PATH, PRONUNCIATION_AUDIO_VERSION, speakableText } from '../src/utils/speakable';
import { handleAuthRequest } from './auth/account';
import { handlePartnerSessionRequest } from './partner';
import { parseRange } from './range';
import { hasSpeech } from './speech';
import { handleSyncRequest } from './sync';
import type { WorkerEnv } from './types';

type Env = WorkerEnv;

// Deepgram Aura 2 running on Workers AI. "theia" is one of its Australian English voices.
// If you change the model or the voice, also change PRONUNCIATION_AUDIO_VERSION in src/utils/speakable.ts.
const TTS_MODEL = '@cf/deepgram/aura-2-en';
const TTS_SPEAKER = 'theia';
// Give up on the model after this long, all tries together. A request can keep working for 30 seconds after
// its listener has gone, so a call that others are waiting for always gets to finish or fail within that time.
const TTS_TIMEOUT_MS = 20_000;
// How many times to ask for a name while someone is waiting to hear it. The app itself waits for 6 seconds and
// then uses the device's own voice.
const TTS_TRIES = 3;

// Saved clips are stored under this prefix, followed by the name's ID.
const CLIP_PREFIX = `${PRONUNCIATION_AUDIO_VERSION}/${TTS_SPEAKER}/`;

// How many names each scheduled run voices. At two runs an hour this uses a little over half of the free
// daily Workers AI allowance and leaves the rest for people who tap a name that has no clip yet. On the free
// plan a run also gets no more than 10 ms of processor time, and voicing ten names took almost 8.
const PREGENERATE_PER_RUN = 5;
// Each run picks its names at random from this many, so names that keep failing cannot hold up all the others.
const PREGENERATE_POOL = 100;

const AUDIO_HEADERS: Record<string, string> = {
  'Content-Type': 'audio/mpeg',
  // A clip never changes for a given version, so browsers can keep it for a year.
  'Cache-Control': 'public, max-age=31536000, immutable',
  'Accept-Ranges': 'bytes',
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

// Recently played clips also stay in memory, because phones often ask for the same clip twice in a row.
const MEMORY_LIMIT = 200;
const memory = new Map<string, ArrayBuffer>();

// Clips that are being loaded or made right now. Everyone who asks for one of them waits for the same clip.
const pending = new Map<string, Promise<ArrayBuffer>>();

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const url = new URL(request.url);

    // Send plain http:// visits to https:// so browsers never show the site as "Not Secure".
    // Local development (wrangler dev) runs on http://localhost, so leave that alone.
    if (url.protocol === 'http:' && !isLocalHost(url.hostname)) {
      url.protocol = 'https:';
      return new Response(null, {
        status: 301,
        headers: {
          Location: url.toString(),
          'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
          'Cache-Control': 'public, max-age=86400',
        },
      });
    }

    // Pages and files come straight from the static assets.
    if (!url.pathname.startsWith('/api/')) {
      return env.ASSETS.fetch(request);
    }

    if (url.pathname.startsWith('/api/auth/')) {
      return handleAuthRequest(request, env, ctx);
    }

    if (url.pathname === '/api/sync') {
      return handleSyncRequest(request, env, ctx);
    }

    if (url.pathname.startsWith('/api/partner-session')) {
      return handlePartnerSessionRequest(request, env, ctx);
    }

    if (!url.pathname.startsWith(PRONUNCIATION_AUDIO_PATH)) {
      return plain(404, 'Not found');
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return plain(405, 'Method not allowed', { Allow: 'GET, HEAD' });
    }

    // Only names in the app can be spoken, so nobody can use this to voice text of their own.
    const file = url.pathname.slice(PRONUNCIATION_AUDIO_PATH.length);
    const item = file.endsWith('.mp3') ? NAMES_BY_ID.get(file.slice(0, -'.mp3'.length)) : undefined;
    if (!item) {
      return plain(404, 'Unknown name');
    }

    let clip: ArrayBuffer;
    try {
      clip = await getClip(item, env, ctx);
    } catch (error) {
      console.error(`Could not voice "${item.id}":`, error instanceof Error ? error.message : error);
      return plain(503, 'Pronunciation is unavailable right now', { 'Retry-After': '60' });
    }

    return audioResponse(request, clip);
  },

  // Runs on the schedule in wrangler.jsonc.
  async scheduled(_controller, env): Promise<void> {
    await pregenerateClips(env);
  },
} satisfies ExportedHandler<Env>;

async function getClip(item: BabyName, env: Env, ctx: ExecutionContext): Promise<ArrayBuffer> {
  const key = CLIP_PREFIX + item.id;

  const recent = memory.get(key);
  if (recent) {
    remember(key, recent);
    return recent;
  }

  let loading = pending.get(key);
  if (!loading) {
    loading = loadClip(item, key, env, ctx).finally(() => pending.delete(key));
    pending.set(key, loading);
    // Finish the clip even if the listener has already moved on.
    ctx.waitUntil(loading.catch(() => undefined));
  }
  return loading;
}

/** Reads the saved clip, or makes one and saves it. */
async function loadClip(
  item: BabyName,
  key: string,
  env: Env,
  ctx: ExecutionContext,
): Promise<ArrayBuffer> {
  const store = env.PRONUNCIATIONS;
  if (store) {
    try {
      const saved = await store.get(key, 'arrayBuffer');
      if (saved && saved.byteLength > 0) {
        remember(key, saved);
        return saved;
      }
    } catch (error) {
      console.warn(`Could not read the saved clip for "${item.id}":`, error instanceof Error ? error.message : error);
    }
  }

  const clip = await generateClip(item, env, TTS_TRIES);
  remember(key, clip);
  if (store) {
    // Nobody has to wait for the save.
    ctx.waitUntil(
      // Store a copy, so the copy kept in memory can never be emptied by the save.
      store.put(key, clip.slice(0)).catch((error: unknown) => {
        console.warn(`Could not save the clip for "${item.id}":`, error instanceof Error ? error.message : error);
      }),
    );
  }
  return clip;
}

/**
 * Voices a few names that have no saved clip yet, roughly in the order the deck shows them. Once every name has
 * a clip, a run makes no AI calls until new names are added to the app.
 */
async function pregenerateClips(env: Env): Promise<void> {
  const store = env.PRONUNCIATIONS;
  if (!store) return;

  const saved = new Set<string>();
  let cursor: string | undefined;
  do {
    const page = await store.list({ prefix: CLIP_PREFIX, cursor });
    for (const { name } of page.keys) saved.add(name);
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);

  const missing = ALL_NAMES.filter((item) => !saved.has(CLIP_PREFIX + item.id));
  if (missing.length === 0) return;

  const pool = missing.slice(0, PREGENERATE_POOL);
  let made = 0;
  for (let n = 0; n < PREGENERATE_PER_RUN && pool.length > 0; n++) {
    const [item] = pool.splice(Math.floor(Math.random() * pool.length), 1);
    try {
      // One try is enough here: a name that stays silent gets another chance in a later run.
      await store.put(CLIP_PREFIX + item.id, await generateClip(item, env, 1));
      made++;
    } catch (error) {
      console.warn(`Could not pre-generate "${item.id}":`, error instanceof Error ? error.message : error);
    }
  }
  console.log(`Pre-generated ${made} pronunciations; ${missing.length - made} names still have none`);
}

/**
 * Voices a name. Now and then the model answers with silence, even for a name it has spoken before, so this asks
 * again until it hears something or runs out of tries. A silent clip is never returned, so it is never saved.
 */
async function generateClip(item: BabyName, env: Env, tries: number): Promise<ArrayBuffer> {
  const signal = AbortSignal.timeout(TTS_TIMEOUT_MS);
  for (let tried = 0; tried < tries; tried++) {
    const clip = await askVoiceModel(item, env, signal);
    if (hasSpeech(clip)) return clip;
  }
  throw new Error(`The voice model sent back only silence (asked ${tries}x)`);
}

async function askVoiceModel(item: BabyName, env: Env, signal: AbortSignal): Promise<ArrayBuffer> {
  const response = await env.AI.run(
    TTS_MODEL,
    { text: speakableText(item), speaker: TTS_SPEAKER, encoding: 'mp3' },
    { returnRawResponse: true, signal },
  );

  const type = response.headers.get('Content-Type') ?? '';
  if (!response.ok || type.includes('json') || type.startsWith('text/')) {
    const detail = (await response.text()).slice(0, 300);
    throw new Error(`The voice model answered ${response.status} (${type || 'no type'}): ${detail}`);
  }

  const clip = await response.arrayBuffer();
  // Even a one-syllable name makes several kilobytes of audio, so anything tiny is a broken answer.
  if (clip.byteLength < 256) {
    throw new Error(`The voice model sent back only ${clip.byteLength} bytes`);
  }
  return clip;
}

function remember(key: string, clip: ArrayBuffer) {
  memory.delete(key);
  memory.set(key, clip);
  if (memory.size > MEMORY_LIMIT) {
    const oldest = memory.keys().next().value;
    if (oldest !== undefined) memory.delete(oldest);
  }
}

function audioResponse(request: Request, clip: ArrayBuffer): Response {
  const size = clip.byteLength;
  const headers = new Headers(AUDIO_HEADERS);
  const range = parseRange(request.headers.get('Range'), size);

  if (range === 'unsatisfiable') {
    headers.set('Content-Range', `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }

  // Safari asks for audio in pieces and will not play it unless it gets the piece it asked for.
  const [start, end] = range ?? [0, size - 1];
  if (range) {
    headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  }
  const body = request.method === 'HEAD' ? null : clip.slice(start, end + 1);
  return new Response(body, { status: range ? 206 : 200, headers });
}

function isLocalHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || hostname.endsWith('.localhost');
}

function plain(status: number, message: string, extraHeaders: Record<string, string> = {}): Response {
  return new Response(message, {
    status,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });
}
