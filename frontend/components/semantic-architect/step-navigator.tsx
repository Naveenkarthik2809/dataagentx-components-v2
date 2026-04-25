"use client";

import { Icon } from "@/components/ui/icon";
import { WIZARD_STEPS } from "@/lib/semantic-architect/types";
import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";

export function StepNavigator() {
  const currentStep = useSemanticArchitectStore((s) => s.currentStep);
  const setStep = useSemanticArchitectStore((s) => s.setStep);

  return (
    <nav aria-label="Wizard steps" className="flex flex-row gap-2">
      {WIZARD_STEPS.map(({ step, label, number }) => {
        const isActive = step === currentStep;
        const isCompleted = step < currentStep;

        let className =
          "flex items-center gap-2 px-4 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

        if (isActive) {
          className += " bg-primary text-on-primary";
        } else if (isCompleted) {
          className += " bg-surface-container-high text-on-surface";
        } else {
          className += " bg-surface-container-low text-on-surface-variant";
        }

        return (
          <button
            key={step}
            type="button"
            onClick={() => setStep(step)}
            className={className}
            aria-current={isActive ? "step" : undefined}
          >
            {isCompleted ? (
              <Icon name="check" size={16} aria-hidden="true" />
            ) : null}
            <span>
              {number} {label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
