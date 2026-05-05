"use client";

// ── Step Indicator ──────────────────────────────────────────────────────────

export interface StepIndicatorProps {
  currentStep: number;
  totalSteps: number;
  steps: { label: string; completed: boolean }[];
  compact?: boolean;
}

export function StepIndicator({ currentStep, totalSteps, steps, compact = false }: StepIndicatorProps) {
  return (
    <div className="flex items-center gap-1 overflow-x-auto">
      {steps.map((step, i) => {
        const stepNum = i + 1;
        const isActive = stepNum === currentStep;
        const isDone = step.completed;

        return (
          <div key={stepNum} className="flex items-center">
            {i > 0 && (
              <div className="w-3 h-px bg-outline-variant/40 shrink-0" />
            )}
            <div className="flex items-center gap-1 shrink-0">
              <span
                className={`w-5 h-5 flex items-center justify-center font-headline font-bold text-[10px] shrink-0 transition-colors ${
                  isActive
                    ? "bg-primary text-on-primary"
                    : isDone
                      ? "bg-tertiary text-on-primary"
                      : "bg-surface-container-high text-on-surface-variant"
                }`}
              >
                {isDone ? "✓" : stepNum}
              </span>
              {!compact && (
                <span
                  className={`font-label text-[9px] uppercase tracking-wider whitespace-nowrap ${
                    isActive ? "text-primary font-bold" : "text-on-surface-variant"
                  }`}
                >
                  {step.label}
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
