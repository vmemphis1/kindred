import type { BabyName } from '../types';

/**
 * Version of the spoken clips. Change it whenever the voice, the model or the rules below change,
 * so browsers and the server stop reusing clips made the old way. (Some v1 clips were silent.)
 */
export const PRONUNCIATION_AUDIO_VERSION = 'v2';

export const PRONUNCIATION_AUDIO_PATH = `/api/pronounce/${PRONUNCIATION_AUDIO_VERSION}/`;

export function pronunciationAudioUrl(id: string): string {
  return `${PRONUNCIATION_AUDIO_PATH}${encodeURIComponent(id)}.mp3`;
}

/**
 * The words the voice reads out for a name.
 *
 * Everyday English names are read as written, because voices already know them.
 * Every other name is read from its sound-it-out guide (Aoife is read as "ee-fuh"), so the
 * voice follows the guide on the card instead of guessing from the spelling. The guide is
 * lower-cased so the stressed syllable is not spelled out letter by letter, and two short
 * syllables are written out in full so they cannot be misread ("a" becomes "ah", and "ly"
 * becomes "lye" because the guides use a lone "y" for the sound in "eye").
 */
export function speakableText(item: Pick<BabyName, 'name' | 'region' | 'pronunciation'>): string {
  const guide = item.pronunciation.trim();
  if (item.region === 'everyday-classic' || !guide) {
    return `${item.name}.`;
  }

  const spoken = guide
    .toLowerCase()
    .split('-')
    .filter(Boolean)
    .map((syllable) => {
      if (syllable === 'a') return 'ah';
      if (/^[bcdfghjklmnpqrstvwxz]y$/.test(syllable)) return `${syllable}e`;
      return syllable;
    })
    .join('-');

  return `${spoken}.`;
}
