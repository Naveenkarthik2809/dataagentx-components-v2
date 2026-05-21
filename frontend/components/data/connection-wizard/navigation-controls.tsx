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
          className="flex items-center gap-2 px-4 py-2.5 text-primary font-medium font-label text-[length:var(--text-label-sm)] hover:bg-surface-container-low rounded-lg transition-colors"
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
          className="flex items-center gap-2 px-5 py-2.5 bg-primary text-on-primary font-label font-medium text-[length:var(--text-label-sm)] rounded-full shadow-card hover:shadow-lg transition-all disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Icon name="check" size={16} />
          Submit
        </button>
      ) : (
        <button
          type="button"
          onClick={onNext}
          disabled={!canGoNext}
          className="flex items-center gap-2 px-5 py-2.5 bg-primary text-on-primary font-label font-medium text-[length:var(--text-label-sm)] rounded-full shadow-card hover:shadow-lg transition-all disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Next
          <Icon name="arrow_forward" size={16} />
        </button>
      )}
    </div>
  );
}
