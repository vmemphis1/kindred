import { AudioLines, LoaderCircle, Volume2 } from 'lucide-react';
import { pronounce, usePronunciationStatus } from '../hooks/usePronunciation';
import type { BabyName } from '../types';

interface PronounceButtonProps {
  item: BabyName;
  variant: 'pill' | 'inline';
  className?: string;
  shortcutHint?: string;
  tabIndex?: number;
}

// The ::after layer makes the tap area a little larger than the button looks, which helps on phones.
const VARIANT_CLASSES: Record<PronounceButtonProps['variant'], string> = {
  pill: 'gap-1.5 rounded-full border border-[#EFE8DC] bg-[#FAF7F2] px-3.5 py-1.5 text-xs font-medium tracking-wide text-[#6A6056] hover:border-[#E4D6C5] hover:bg-[#F5EEE4] after:-inset-1.5 dark:border-[#39322C] dark:bg-[#29231F] dark:text-[#CEC3B7] dark:hover:border-[#4E453D] dark:hover:bg-[#332C27]',
  inline:
    '-mx-1.5 -my-1 gap-1 rounded-full px-1.5 py-1 hover:bg-[#F5EEE4] hover:text-[#1F1C19] after:-inset-x-0.5 after:-inset-y-2 dark:hover:bg-[#2D2722] dark:hover:text-[#F4EFE9]',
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
      className={`relative inline-flex items-center transition-all duration-150 active:scale-95 cursor-pointer after:absolute focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06354]/30 dark:focus-visible:ring-[#F07C6E]/40 ${VARIANT_CLASSES[variant]} ${className}`}
    >
      <Icon
        aria-hidden="true"
        className={`h-3.5 w-3.5 shrink-0 text-[#E06354] dark:text-[#F07C6E] ${
          status === 'loading' ? 'motion-safe:animate-spin' : status === 'playing' ? 'motion-safe:animate-pulse' : ''
        }`}
      />
      <span>/{item.pronunciation}/</span>
    </button>
  );
}
