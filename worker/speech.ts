// The voice model sends its clips as mono MPEG-2 Layer III audio. These are the bit rates (kbit/s) and the
// sample rates (Hz) that a frame of that kind can have.
const BIT_RATES = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
const SAMPLE_RATES = [22050, 24000, 16000];

// A frame lasts 24 ms, and its volume goes up in steps of 1.5 dB. In clips from the voice model, a spoken name
// had at least 9 frames this loud. Silence had none, and silence with a breath in it had 3.
const LOUD = 159;
const LOUD_FRAMES_IN_SPEECH = 6;

/**
 * Whether an MP3 holds a spoken name, and not just silence or a breath. Decoding it would take a Worker too long,
 * but every frame of an MP3 states its own volume, so this only reads those. It cannot tell for audio of any
 * other kind, and takes that to be speech.
 */
export function hasSpeech(clip: ArrayBuffer): boolean {
  const bytes = new Uint8Array(clip);
  let at = 0;
  let loudFrames = 0;

  while (at + 11 <= bytes.length) {
    const bitRate = BIT_RATES[bytes[at + 2] >> 4];
    const sampleRate = SAMPLE_RATES[(bytes[at + 2] >> 2) & 3];
    const isKnownKind =
      bytes[at] === 0xff && (bytes[at + 1] & 0xfe) === 0xf2 && bytes[at + 3] >> 6 === 3;
    if (!isKnownKind || !bitRate || !sampleRate) return true;

    // The volume follows the 4-byte frame header and, if there is one, a 2-byte checksum.
    const info = at + (bytes[at + 1] & 1 ? 4 : 6);
    const soundBits = ((bytes[info + 1] & 0x7f) << 5) | (bytes[info + 2] >> 3);
    const volume = ((bytes[info + 3] & 0x03) << 6) | (bytes[info + 4] >> 2);
    if (soundBits > 0 && volume >= LOUD) loudFrames++;
    if (loudFrames === LOUD_FRAMES_IN_SPEECH) return true;

    const padding = (bytes[at + 2] >> 1) & 1;
    at += Math.floor((72_000 * bitRate) / sampleRate) + padding;
  }
  return false;
}
