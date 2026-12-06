import { useState } from 'react';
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

export function OnboardingModal({
  totalNames,
  girlCount,
  boyCount,
  unisexCount,
  canSignIn,
  onOpenSignIn,
  onComplete,
}: OnboardingModalProps) {
  const [selectedGender, setSelectedGender] = useState<GenderFilter>('all');
  const [surname, setSurname] = useState('');

  return (
    <div className="animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-[#1F1C19]/45 p-4 backdrop-blur-sm dark:bg-black/70">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
        className="animate-modal-in relative max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-[24px] sm:rounded-[28px] border border-[#E8DFD1] bg-[#FAF7F2] p-5 shadow-2xl sm:p-8 dark:border-[#362F2A] dark:bg-[#1C1816]"
      >
        {/* Top warm glow */}
        <div className="pointer-events-none absolute -top-20 left-1/2 h-44 w-72 -translate-x-1/2 rounded-full bg-[#E06354]/14 blur-3xl dark:bg-[#E06354]/18" />

        <div className="relative text-center">
          <BrandMark className="mx-auto mb-3 sm:mb-4 h-11 w-11 sm:h-13 sm:w-13 rounded-2xl shadow-md shadow-[#E06354]/25 dark:shadow-[#E06354]/15" />

          <h1
            id="onboarding-title"
            className="font-serif text-2xl sm:text-[34px] font-semibold tracking-tight text-[#1F1C19] dark:text-[#F4EFE9]"
          >
            Welcome to Kindred
          </h1>
        </div>

        {/* Gender picker */}
        <div className="mt-4 sm:mt-6">
          <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
            {(
              [
                {
                  id: 'girl',
                  label: 'Girl',
                  count: girlCount,
                  activeClass:
                    'border-[#C95D63] bg-[#FDF0F0] text-[#9E3B41] ring-2 ring-[#C95D63]/20 dark:border-[#DC747A] dark:bg-[#C95D63]/18 dark:text-[#F2A4A9] dark:ring-[#C95D63]/25',
                  dotClass: 'bg-[#C95D63] dark:bg-[#E27B81]',
                },
                {
                  id: 'boy',
                  label: 'Boy',
                  count: boyCount,
                  activeClass:
                    'border-[#3B6E8C] bg-[#EEF5F9] text-[#285068] ring-2 ring-[#3B6E8C]/20 dark:border-[#5C9ABF] dark:bg-[#4A89AD]/20 dark:text-[#99CBE8] dark:ring-[#4A89AD]/25',
                  dotClass: 'bg-[#3B6E8C] dark:bg-[#6BA8CC]',
                },
                {
                  id: 'all',
                  label: 'All',
                  count: totalNames,
                  activeClass:
                    'border-[#E06354] bg-[#FEF3F1] text-[#A83E31] ring-2 ring-[#E06354]/20 dark:border-[#E87263] dark:bg-[#E06354]/18 dark:text-[#F7A499] dark:ring-[#E06354]/25',
                  dotClass: 'bg-[#E06354] dark:bg-[#F07C6E]',
                },
              ] as const
            ).map((opt) => {
              const active = selectedGender === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedGender(opt.id)}
                  className={`flex flex-col items-center justify-center rounded-2xl border px-2.5 py-2.5 sm:px-3 sm:py-3.5 text-center transition-all duration-200 active:scale-[0.96] cursor-pointer ${
                    active
                      ? `${opt.activeClass} -translate-y-0.5 shadow-sm`
                      : 'border-[#E6DDD0] bg-white text-[#47403A] hover:-translate-y-0.5 hover:border-[#D4C7B7] dark:border-[#362F2A] dark:bg-[#25201D] dark:text-[#DDD4CA] dark:hover:border-[#524840]'
                  }`}
                >
                  <span className={`mb-1 sm:mb-1.5 h-2 w-2 sm:h-2.5 sm:w-2.5 rounded-full ${opt.dotClass}`} />
                  <span className="text-xs sm:text-sm font-semibold">{opt.label}</span>
                  <span className="mt-0.5 text-[10px] sm:text-[11px] opacity-75">{opt.count.toLocaleString()}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setSelectedGender('unisex')}
            className={`mt-2 sm:mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-1.5 sm:py-2 text-xs font-medium transition-all duration-200 active:scale-[0.98] cursor-pointer ${
              selectedGender === 'unisex'
                ? 'border-[#4A7C59] bg-[#EFF6F1] text-[#2F5B3C] ring-2 ring-[#4A7C59]/20 dark:border-[#629B73] dark:bg-[#4A7C59]/22 dark:text-[#9ED3AE] dark:ring-[#4A7C59]/25'
                : 'border-[#E6DDD0] bg-white/80 text-[#6E655D] hover:border-[#D4C7B7] dark:border-[#362F2A] dark:bg-[#25201D]/85 dark:text-[#A99E93] dark:hover:border-[#524840]'
            }`}
          >
            Unisex ({unisexCount})
          </button>
        </div>

        {/* Optional surname preview */}
        <div className="mt-4 sm:mt-5">
          <label
            htmlFor="onboarding-surname"
            className="mb-1 sm:mb-1.5 block text-xs font-medium text-[#6E655D] dark:text-[#A99E93]"
          >
            Last name <span className="text-[#9E9388] dark:text-[#8E8378]">(optional)</span>
          </label>
          <input
            id="onboarding-surname"
            type="text"
            value={surname}
            onChange={(e) => setSurname(e.target.value)}
            placeholder="Last name..."
            maxLength={32}
            className="w-full rounded-xl border border-[#E4DACE] bg-white px-3.5 py-2 sm:py-2.5 text-sm text-[#1F1C19] placeholder:text-[#ACA297] focus:border-[#E06354] focus:outline-none focus:ring-2 focus:ring-[#E06354]/20 dark:border-[#362F2A] dark:bg-[#25201D] dark:text-[#F4EFE9] dark:placeholder:text-[#8E8378] dark:focus:border-[#F07C6E] dark:focus:ring-[#F07C6E]/25"
          />
        </div>

        {/* CTA */}
        <button
          type="button"
          onClick={() => onComplete(selectedGender, surname)}
          className="mt-4 sm:mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#1F1C19] px-5 py-3 sm:py-3.5 text-sm font-semibold text-[#FAF7F2] shadow-lg shadow-[#1F1C19]/15 transition-all hover:bg-[#342F2A] active:scale-[0.98] dark:bg-[#F2EAE0] dark:text-[#1A1614] dark:shadow-black/30 dark:hover:bg-[#E4DACD] cursor-pointer"
        >
          Enter
        </button>

        {canSignIn && onOpenSignIn && (
          <button
            type="button"
            onClick={onOpenSignIn}
            className="mt-2.5 w-full py-1 text-center text-xs font-medium text-[#7A7065] transition-colors hover:text-[#1F1C19] dark:text-[#A99E93] dark:hover:text-[#F4EFE9] cursor-pointer"
          >
            Already have an account? <span className="font-semibold underline">Sign in</span>
          </button>
        )}
      </div>
    </div>
  );
}
