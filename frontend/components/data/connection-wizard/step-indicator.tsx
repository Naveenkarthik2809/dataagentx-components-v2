"use client";

// ── Step Indicator ──────────────────────────────────────────────────────────

export interface StepIndicatorProps {
  currentStep: number;
  totalSteps: number;
  steps: { label: string; completed: boolean }[];
  compact?: boolean;
}

export function StepIndicator({ currentStep, totalSteps, steps, compact }: StepIndicatorProps) {
  return (
    <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
      {steps.map((step, i) => {
        const stepNum = i + 1;
        const isActive = stepNum === currentStep;
        const isDone = step.completed;

        return (
          <div key={stepNum} className="flex items-center">
            {i > 0 && (
              <div
                className={`w-4 sm:w-6 h-px mx-0.5 transition-colors duration-300 ${
                  isDone ? "bg-primary/60" : "bg-outline/20"
                }`}
              />
            )}

            <div
              className={`relative flex items-center gap-1.5 px-2 py-1 sm:px-3 sm:py-1.5 rounded-md text-xs font-label font-medium whitespace-nowrap transition-all duration-200 ${
                isActive
                  ? "bg-primary text-on-primary shadow-sm"
                  : isDone
                    ? "bg-primary/8 text-primary"
                    : "text-on-surface-variant/60"
              }`}
            >
              <span
                className={`w-4 h-4 flex items-center justify-center text-[10px] font-bold rounded-full shrink-0 ${
                  isActive
                    ? "bg-on-primary/20 text-on-primary"
                    : isDone
                      ? "bg-primary/15 text-primary"
                      : "bg-surface-container text-on-surface-variant/60"
                }`}
              >
                {isDone ? "✓" : stepNum}
              </span>
              {/* Show label on non-compact or for active step */}
              {(!compact || isActive) && (
                <span>{step.label}</span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
