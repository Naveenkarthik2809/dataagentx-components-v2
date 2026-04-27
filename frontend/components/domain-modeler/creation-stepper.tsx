"use client";

import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";

const steps = [
  { num: 1, label: "Entities", href: "/models/domain-models/entities?mode=new" },
  { num: 2, label: "Events", href: "/models/domain-models/events?mode=new" },
  { num: 3, label: "Actions", href: "/models/domain-models/actions?mode=new" },
];

interface CreationStepperProps {
  /** 1-based current step number */
  currentStep: 1 | 2 | 3;
}

export function CreationStepper({ currentStep }: CreationStepperProps) {
  const router = useRouter();

  const prevStep = currentStep > 1 ? steps[currentStep - 2] : null;
  const nextStep = currentStep < 3 ? steps[currentStep] : null;

  return (
    <div className="flex items-center justify-between bg-surface-container-lowest border border-outline-variant/15 px-6 py-3 mb-6 shadow-brutalist">
      {/* Step indicators */}
      <div className="flex items-center gap-3">
        {steps.map((step, i) => {
          const isDone = step.num < currentStep;
          const isActive = step.num === currentStep;
          return (
            <div key={step.num} className="flex items-center gap-2">
              {i > 0 && <div className="w-6 h-px bg-outline-variant mx-1" />}
              <span
                className={`w-6 h-6 flex items-center justify-center font-headline font-bold text-xs shrink-0 ${
                  isActive
                    ? "bg-primary text-on-primary"
                    : isDone
                      ? "bg-tertiary text-on-primary"
                      : "bg-surface-container-high text-on-surface-variant"
                }`}
              >
                {isDone ? "✓" : step.num}
              </span>
              <span
                className={`font-label text-[length:var(--text-label-sm)] uppercase tracking-widest whitespace-nowrap ${
                  isActive ? "text-primary font-bold" : "text-on-surface-variant"
                }`}
              >
                {step.label}
              </span>
            </div>
          );
        })}
      </div>

      {/* Navigation buttons */}
      <div className="flex items-center gap-3">
        {prevStep && (
          <button
            type="button"
            onClick={() => router.push(prevStep.href)}
            className="px-5 py-2 border border-outline-variant/40 text-on-surface font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest hover:bg-surface-container-low transition-colors"
          >
            Back
          </button>
        )}
        {nextStep && (
          <button
            type="button"
            onClick={() => router.push(nextStep.href)}
            className="px-5 py-2 bg-primary text-on-primary font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist flex items-center gap-2"
          >
            Proceed to {nextStep.label}
            <Icon name="arrow_forward" size={16} />
          </button>
        )}
        {currentStep === 3 && (
          <button
            type="button"
            onClick={() => router.push("/models/domain-models")}
            className="px-5 py-2 bg-primary text-on-primary font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist flex items-center gap-2"
          >
            Deploy Model
            <Icon name="rocket_launch" size={16} />
          </button>
        )}
      </div>
    </div>
  );
}
