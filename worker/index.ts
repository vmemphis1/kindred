import { NAMES_BY_ID } from '../src/data/names';
import type { BabyName } from '../src/types';
import { PRONUNCIATION_AUDIO_PATH, PRONUNCIATION_AUDIO_VERSION, speakableText } from '../src/utils/speakable';
import { handleAuthRequest } from './auth/account';
import { parseRange } from './range';
import { handleSyncRequest } from './sync';
import type { WorkerEnv } from './types';

type Env = WorkerEnv;

// Deepgram Aura 2 running on Workers AI. "theia" is one of its Australian English voices.
// If you change the model or the voice, also change PRONUNCIATION_AUDIO_VERSION in src/utils/speakable.ts.
const TTS_MODEL = '@cf/deepgram/aura-2-en';
const TTS_SPEAKER = 'theia';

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
} satisfies ExportedHandler<Env>;

async function getClip(item: BabyName, env: Env, ctx: ExecutionContext): Promise<ArrayBuffer> {
  const key = `${PRONUNCIATION_AUDIO_VERSION}/${TTS_SPEAKER}/${item.id}`;

  const recent = memory.get(key);
  if (recent) {
    remember(key, recent);
    return recent;
  }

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

  const generating = generateClip(item, env);
  if (store) {
    // Save the new clip even if the listener has already moved on.
    ctx.waitUntil(
      generating.then(
        (clip) =>
          // Store a copy, so the copy kept in memory can never be emptied by the save.
          store.put(key, clip.slice(0)).catch((error: unknown) => {
            console.warn(`Could not save the clip for "${item.id}":`, error instanceof Error ? error.message : error);
          }),
        () => undefined,
      ),
    );
  }

  const clip = await generating;
  remember(key, clip);
  return clip;
}

async function generateClip(item: BabyName, env: Env): Promise<ArrayBuffer> {
  const response = await env.AI.run(
    TTS_MODEL,
    { text: speakableText(item), speaker: TTS_SPEAKER, encoding: 'mp3' },
    { returnRawResponse: true },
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
