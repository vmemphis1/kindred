import { AudioLines, LoaderCircle, Volume2 } from 'lucide-react';
import { pronounce, usePronunciationStatus } from '../hooks/usePronunciation';
import type { BabyName } from '../types';

interface PronounceButtonProps {
  item: BabyName;
  variant: 'card' | 'inline';
  className?: string;
  shortcutHint?: string;
  tabIndex?: number;
}

// The ::after layer enlarges the tap area for comfortable mobile tapping.
const VARIANT_CLASSES: Record<PronounceButtonProps['variant'], string> = {
  card: '-mx-2 gap-1.5 rounded-full px-2 py-1 text-[13px] font-normal tracking-wide text-ink-muted hover:bg-subtle/80 hover:text-ink after:-inset-x-1 after:-inset-y-1.5',
  inline:
    '-mx-1.5 -my-0.5 gap-1 rounded-full px-1.5 py-0.5 text-[11px] text-ink-muted hover:bg-subtle/80 hover:text-ink after:-inset-x-0.5 after:-inset-y-2',
};

export function PronounceButton({ item, variant, className = '', shortcutHint, tabIndex }: PronounceButtonProps) {
  const status = usePronunciationStatus(item.id);
  const busy = status !== 'idle';
  const Icon = status === 'loading' ? LoaderCircle : status === 'playing' ? AudioLines : Volume2;
  const label = busy ? `Stop pronunciation of ${item.name}` : `Play pronunciation of ${item.name}`;
  const hint = busy ? 'Stop' : 'Hear pronunciation';

  return (
    <button
      type="button"
      onClick={() => pronounce(item)}
      aria-label={label}
      title={shortcutHint ? `${hint} (${shortcutHint})` : hint}
      tabIndex={tabIndex}
      className={`relative inline-flex items-center transition-colors duration-150 cursor-pointer after:absolute focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage/30 ${VARIANT_CLASSES[variant]} ${className}`}
    >
      <Icon
        aria-hidden="true"
        className={`h-3.5 w-3.5 shrink-0 text-sage ${
          status === 'loading' ? 'motion-safe:animate-spin' : status === 'playing' ? 'motion-safe:animate-pulse' : ''
        }`}
        strokeWidth={1.85}
      />
      <span>/{item.pronunciation}/</span>
    </button>
  );
}
