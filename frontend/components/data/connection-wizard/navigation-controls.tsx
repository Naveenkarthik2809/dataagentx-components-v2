"use client";

import { Icon } from "@/components/ui/icon";

// ── Navigation Controls (stub — full implementation in task 3.3) ────────────

export interface NavigationControlsProps {
  canGoBack: boolean;
  canGoNext: boolean;
  isLastStep: boolean;
  onBack: () => void;
  onNext: () => void;
  onSubmit: () => void;
}

export function NavigationControls({
  canGoBack,
  canGoNext,
  isLastStep,
  onBack,
  onNext,
  onSubmit,
}: NavigationControlsProps) {
  return (
    <div className="flex items-center justify-between">
      {/* Back button */}
      {canGoBack ? (
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-2 px-4 py-2.5 border border-outline-variant/30 text-on-surface-variant font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest hover:bg-surface-container-low transition-colors"
        >
          <Icon name="arrow_back" size={16} />
          Back
        </button>
      ) : (
        <div />
      )}

      {/* Next / Submit button */}
      {isLastStep ? (
        <button
          type="button"
          onClick={onSubmit}
          disabled={!canGoNext}
          className="flex items-center gap-2 px-5 py-2.5 bg-primary text-on-primary font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist hover:shadow-none hover:translate-x-0.5 hover:translate-y-0.5 transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:translate-x-0 disabled:translate-y-0 disabled:shadow-brutalist"
        >
          <Icon name="check" size={16} />
          Submit
        </button>
      ) : (
        <button
          type="button"
          onClick={onNext}
          disabled={!canGoNext}
          className="flex items-center gap-2 px-5 py-2.5 bg-primary text-on-primary font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist hover:shadow-none hover:translate-x-0.5 hover:translate-y-0.5 transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:translate-x-0 disabled:translate-y-0 disabled:shadow-brutalist"
        >
          Next
          <Icon name="arrow_forward" size={16} />
        </button>
      )}
    </div>
  );
}
