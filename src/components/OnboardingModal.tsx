import { useState } from 'react';
import { useSlidingIndicator } from '../hooks/useSlidingIndicator';
import type { GenderFilter } from '../types';
import { BrandMark } from './BrandMark';

interface OnboardingModalProps {
  totalNames: number;
  girlCount: number;
  boyCount: number;
  unisexCount: number;
  canSignIn?: boolean;
  onOpenSignIn?: () => void;
  onComplete: (gender: GenderFilter, surname: string) => void;
}

const GENDER_OPTIONS: { id: GenderFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'girl', label: 'Girl' },
  { id: 'boy', label: 'Boy' },
  { id: 'unisex', label: 'Unisex' },
];

export function OnboardingModal({
  canSignIn,
  onOpenSignIn,
  onComplete,
}: OnboardingModalProps) {
  const [selectedGender, setSelectedGender] = useState<GenderFilter>('all');
  const [surname, setSurname] = useState('');
  const genderSlider = useSlidingIndicator<HTMLDivElement>(selectedGender);

  return (
    <div className="animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 dark:bg-black/65">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
        className="animate-modal-in relative max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto rounded-[28px] border border-line bg-canvas px-6 py-8 paper-card sm:px-8 sm:py-9"
      >
        <div className="text-center">
          <BrandMark className="mx-auto h-9 w-9 text-rose" />

          <h1
            id="onboarding-title"
            className="mt-4 font-serif text-[30px] sm:text-[34px] font-normal leading-tight tracking-[-0.02em] text-ink"
          >
            Welcome to Kindred
          </h1>
          <p className="mx-auto mt-2 max-w-[260px] text-[13px] leading-relaxed text-ink-secondary">
            Discover baby names with meanings from around the world.
          </p>
        </div>

        {/* Sleek single gender segmented pill */}
        <div className="mt-6">
          <div
            ref={genderSlider.containerRef}
            role="group"
            aria-label="Choose name gender"
            className="relative grid grid-cols-4 overflow-hidden rounded-full bg-subtle p-1"
          >
            <span
              aria-hidden="true"
              style={genderSlider.indicatorStyle}
              className={`pointer-events-none absolute top-0 left-0 z-0 rounded-full bg-surface shadow-xs ${
                genderSlider.animated ? 'sliding-pill' : ''
              }`}
            />
            {GENDER_OPTIONS.map((opt) => {
              const active = selectedGender === opt.id;
              return (
                <button
                  key={opt.id}
                  ref={genderSlider.setItemRef(opt.id)}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedGender(opt.id)}
                  className={`relative z-10 rounded-full py-2 text-xs transition-colors duration-200 cursor-pointer ${
                    active ? 'font-semibold text-ink' : 'font-medium text-ink-secondary hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional surname preview */}
        <div className="mt-4">
          <label htmlFor="onboarding-surname" className="sr-only">
            Last name (optional)
          </label>
          <input
            id="onboarding-surname"
            type="text"
            value={surname}
            onChange={(e) => setSurname(e.target.value)}
            placeholder="Last name (optional)"
            maxLength={32}
            className="w-full rounded-full border border-line bg-surface px-4 py-2.5 text-center text-sm text-ink placeholder:text-ink-muted transition-colors focus:border-sage focus:outline-none focus:ring-2 focus:ring-sage/15"
          />
        </div>

        {/* Primary CTA */}
        <button
          type="button"
          onClick={() => onComplete(selectedGender, surname)}
          className="mt-5 flex w-full items-center justify-center rounded-full bg-sage-fill px-5 py-3 text-sm font-medium text-on-accent transition-[background-color,transform] duration-150 hover:bg-sage-hover active:scale-[0.98] cursor-pointer"
        >
          Start Discovering
        </button>

        {canSignIn && onOpenSignIn && (
          <button
            type="button"
            onClick={onOpenSignIn}
            className="mt-3 w-full py-1 text-center text-xs font-medium text-ink-secondary transition-colors hover:text-ink cursor-pointer"
          >
            Sign in to sync
          </button>
        )}
      </div>
    </div>
  );
}
