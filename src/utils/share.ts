import { NAMES_BY_ID, SORTED_IDS } from '../data/names';
import type { BabyName, ShortlistEntry } from '../types';

const ID_TO_INDEX = new Map<string, number>(SORTED_IDS.map((id, i) => [id, i]));
const MAX_SHARE_INPUT_LENGTH = 12_000;
const SHARE_TOKEN_PATTERN = /^k1\.[0-9a-z]{1,4}(?:-[0-9a-z]{1,4})*$/;

/**
 * Encodes a list of baby-name IDs into a compact URL-safe token (zero backend required).
 */
export function encodeShortlistCode(ids: string[]): string {
  const indices: number[] = [];
  for (const id of ids) {
    const idx = ID_TO_INDEX.get(id);
    if (idx !== undefined) indices.push(idx);
  }
  indices.sort((a, b) => a - b);
  if (indices.length === 0) return '';

  // Delta-encoded base36 string for tiny share links
  const deltas: string[] = [];
  let prev = 0;
  for (const idx of indices) {
    deltas.push((idx - prev).toString(36));
    prev = idx;
  }
  return `k1.${deltas.join('-')}`;
}

/**
 * Decodes either a full share URL (containing #partner=...) or a bare k1.xxx code.
 * Enforces strict format and length limits to guard against malformed/DoS URLs.
 */
export function decodeShortlistCode(input: string): string[] {
  if (typeof input !== 'string' || input.length > MAX_SHARE_INPUT_LENGTH) return [];
  const trimmed = input.trim();
  if (!trimmed) return [];

  let token = trimmed;
  const hashMatch = trimmed.match(/partner=([a-zA-Z0-9._-]+)/);
  if (hashMatch) {
    token = hashMatch[1];
  } else if (trimmed.startsWith('#partner=')) {
    token = trimmed.slice('#partner='.length);
  }

  if (!SHARE_TOKEN_PATTERN.test(token)) return [];
  const body = token.slice(3);
  const parts = body.split('-');
  if (parts.length > SORTED_IDS.length) return [];

  const ids: string[] = [];
  let cursor = 0;
  for (const part of parts) {
    const delta = parseInt(part, 36);
    if (Number.isNaN(delta) || delta < 0) return [];
    cursor += delta;
    if (cursor >= SORTED_IDS.length) return [];
    const id = SORTED_IDS[cursor];
    if (id) ids.push(id);
  }
  return Array.from(new Set(ids));
}

export function buildPartnerShareUrl(ids: string[]): string {
  const code = encodeShortlistCode(ids);
  if (!code) return window.location.origin + window.location.pathname;
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#partner=${code}`;
}

export function formatShortlistText(
  entries: Array<{ entry: ShortlistEntry; item: BabyName }>,
  surname: string,
): string {
  const cleanSurname = surname.trim();
  const lines = [
    `Kindred Baby Name Shortlist (${entries.length})`,
    '─'.repeat(38),
    ...entries.map(({ entry, item }) => {
      const fullName = cleanSurname ? `${item.name} ${cleanSurname}` : item.name;
      const star = entry.superLiked ? '★ ' : '• ';
      const notePart = entry.note?.trim() ? ` — Note: ${entry.note.trim()}` : '';
      return `${star}${fullName} (${item.origin}, ${item.gender}) — "${item.meaning}" [${item.pronunciation}]${notePart}`;
    }),
  ];
  return lines.join('\n');
}

/**
 * Neutralizes spreadsheet formula injection (CSV Injection) when opening exports
 * in Excel, Google Sheets, or LibreOffice Calc.
 */
function escapeCsvCell(val: string): string {
  const safe = /^[=+\-@\t\r]/.test(val.trimStart()) ? `'${val}` : val;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildShortlistCsv(
  entries: Array<{ entry: ShortlistEntry; item: BabyName }>,
  surname: string,
): string {
  const cleanSurname = surname.trim();
  const header = ['Name', 'Full Name', 'Top Pick', 'Gender', 'Origin', 'Pronunciation', 'Meaning', 'Vibes', 'Note'];
  const rows = entries.map(({ entry, item }) => [
    item.name,
    cleanSurname ? `${item.name} ${cleanSurname}` : item.name,
    entry.superLiked ? 'Yes' : 'No',
    item.gender,
    item.origin,
    item.pronunciation,
    item.meaning,
    item.vibes.join(', '),
    entry.note?.trim() ?? '',
  ]);
  return [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}

export function validatePartnerIds(ids: string[]): string[] {
  return ids.filter((id) => NAMES_BY_ID.has(id));
}
