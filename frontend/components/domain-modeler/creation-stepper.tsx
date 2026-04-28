"use client";

import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { useModelCreationStore, type CreationStep } from "@/stores/model-creation-store";
import { toast } from "sonner";

interface CreationStepperProps {
  currentStep: CreationStep;
}

export function CreationStepper({ currentStep }: CreationStepperProps) {
  const router = useRouter();
  const mode = useModelCreationStore((s) => s.mode);
  const modelId = useModelCreationStore((s) => s.modelId);
  const validateStep = useModelCreationStore((s) => s.validateStep);
  const saveDraft = useModelCreationStore((s) => s.saveDraft);
  const deploy = useModelCreationStore((s) => s.deploy);
  const draftSavedAt = useModelCreationStore((s) => s.draftSavedAt);

  const isEdit = mode === "edit";
  const modeParam = isEdit ? `edit&id=${modelId}` : "new";

  const steps = [
    { num: 1 as CreationStep, label: "Entities", href: `/models/domain-models/entities?mode=${modeParam}` },
    { num: 2 as CreationStep, label: "Events", href: `/models/domain-models/events?mode=${modeParam}` },
    { num: 3 as CreationStep, label: "Actions", href: `/models/domain-models/actions?mode=${modeParam}` },
  ];

  const prevStep = currentStep > 1 ? steps[currentStep - 2] : null;
  const nextStep = currentStep < 3 ? steps[currentStep] : null;

  const handleNext = () => {
    if (!nextStep) return;
    const result = validateStep(currentStep);
    if (!result.valid) {
      toast.error(result.message, { duration: 4000 });
      return;
    }
    router.push(nextStep.href);
  };

  const handleDeploy = () => {
    const result = deploy();
    if (!result.valid) {
      toast.error(result.message, { duration: 4000 });
      return;
    }
    toast.success(isEdit ? "Model saved successfully!" : "Model deployed successfully!");
    router.push("/models/domain-models");
  };

  const handleSaveDraft = () => {
    saveDraft();
    toast.success("Draft saved — you can continue later from the Overview page");
  };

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
              <span className={`w-6 h-6 flex items-center justify-center font-headline font-bold text-xs shrink-0 ${
                isActive ? "bg-primary text-on-primary"
                  : isDone ? "bg-tertiary text-on-primary"
                  : "bg-surface-container-high text-on-surface-variant"
              }`}>
                {isDone ? "✓" : step.num}
              </span>
              <span className={`font-label text-[length:var(--text-label-sm)] uppercase tracking-widest whitespace-nowrap ${
                isActive ? "text-primary font-bold" : "text-on-surface-variant"
              }`}>
                {step.label}
              </span>
            </div>
          );
        })}
        {draftSavedAt && (
          <span className="ml-4 font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
            Last saved: {new Date(draftSavedAt).toLocaleTimeString()}
          </span>
        )}
      </div>

      {/* Navigation + actions */}
      <div className="flex items-center gap-3">
        {!isEdit && (
          <button type="button" onClick={handleSaveDraft}
            className="px-4 py-2 border border-outline-variant/40 text-on-surface font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest hover:bg-surface-container-low transition-colors">
            Save Draft
          </button>
        )}
        {prevStep && (
          <button type="button" onClick={() => router.push(prevStep.href)}
            className="px-4 py-2 border border-outline-variant/40 text-on-surface font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest hover:bg-surface-container-low transition-colors">
            Back
          </button>
        )}
        {nextStep && (
          <button type="button" onClick={handleNext}
            className="px-5 py-2 bg-primary text-on-primary font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist flex items-center gap-2">
            Proceed to {nextStep.label}
            <Icon name="arrow_forward" size={16} />
          </button>
        )}
        {currentStep === 3 && (
          <button type="button" onClick={handleDeploy}
            className="px-5 py-2 bg-primary text-on-primary font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist flex items-center gap-2">
            {isEdit ? "Save Model" : "Deploy Model"}
            <Icon name={isEdit ? "save" : "rocket_launch"} size={16} />
          </button>
        )}
      </div>
    </div>
  );
}
