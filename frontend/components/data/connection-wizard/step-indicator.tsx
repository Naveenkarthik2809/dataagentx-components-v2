"use client";

import { useState } from "react";

// ── Step Indicator ──────────────────────────────────────────────────────────

export interface StepIndicatorProps {
  currentStep: number;
  totalSteps: number;
  steps: { label: string; completed: boolean }[];
  compact?: boolean;
}

export function StepIndicator({ currentStep, totalSteps, steps }: StepIndicatorProps) {
  const [hoveredStep, setHoveredStep] = useState<number | null>(null);

  return (
    <div className="flex items-center gap-1 overflow-x-auto">
      {steps.map((step, i) => {
        const stepNum = i + 1;
        const isActive = stepNum === currentStep;
        const isDone = step.completed;

        return (
          <div key={stepNum} className="flex items-center relative">
            {i > 0 && (
              <div className="w-3 h-px bg-outline-variant/40 shrink-0" />
            )}
            <div
              className="flex items-center gap-1 shrink-0 relative"
              onMouseEnter={() => setHoveredStep(stepNum)}
              onMouseLeave={() => setHoveredStep(null)}
            >
              <span
                className={`w-5 h-5 flex items-center justify-center font-headline font-bold text-[10px] shrink-0 transition-colors ${
                  isActive
                    ? "bg-primary text-on-primary"
                    : isDone
                      ? "bg-[#34c759]/10 text-[#34c759]"
                      : "bg-surface-container-high text-on-surface-variant"
                }`}
                aria-label={step.label}
              >
                {isDone ? "✓" : stepNum}
              </span>
              {/* Tooltip */}
              {hoveredStep === stepNum && (
                <div
                  role="tooltip"
                  aria-label={step.label}
                  className="absolute top-full left-1/2 -translate-x-1/2 mt-1 px-2 py-1 bg-inverse-surface text-inverse-on-surface text-[10px] font-label whitespace-nowrap z-50 shadow-md"
                >
                  {step.label}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
