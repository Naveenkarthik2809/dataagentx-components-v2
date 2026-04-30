"use client";

import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { useModelCreationStore, type CreationStep } from "@/stores/model-creation-store";
import { toast } from "sonner";

const STEPS = [
  { num: 1 as CreationStep, label: "Entities", path: "entities" },
  { num: 2 as CreationStep, label: "Events & Actions", path: "events-actions" },
];

interface CreationStepperProps {
  currentStep: CreationStep;
}

export function CreationStepper({ currentStep }: CreationStepperProps) {
  const router = useRouter();
  const mode = useModelCreationStore((s) => s.mode);
  const modelId = useModelCreationStore((s) => s.modelId);
  const validateStep = useModelCreationStore((s) => s.validateStep);
  const markStepComplete = useModelCreationStore((s) => s.markStepComplete);
  const deploy = useModelCreationStore((s) => s.deploy);
  const reset = useModelCreationStore((s) => s.reset);
  const draftSavedAt = useModelCreationStore((s) => s.draftSavedAt);

  const isEdit = mode === "edit";
  const modeParam = isEdit ? `edit&id=${modelId}` : "new";
  const isFirst = currentStep === 1;
  const isLast = currentStep === 2;

  const goToStep = (step: CreationStep) => {
    const stepDef = STEPS[step - 1];
    router.push(`/models/domain-models/${stepDef.path}?mode=${modeParam}`);
  };

  const handleNext = () => {
    const result = validateStep(currentStep);
    if (!result.valid) {
      toast.error(result.message, { duration: 4000 });
      return;
    }
    markStepComplete(1);
    goToStep(2);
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

  const handleExit = () => {
    reset();
    router.push("/models/domain-models");
  };

  return (
    <div className="flex items-center justify-between bg-surface-container-lowest border-b border-outline-variant/15 px-3 py-1.5 gap-2">
      {/* Step indicators */}
      <div className="flex items-center gap-0 min-w-0 overflow-hidden">
        {STEPS.map((step, i) => {
          const isDone = step.num < currentStep;
          const isActive = step.num === currentStep;
          return (
            <div key={step.num} className="flex items-center">
              {i > 0 && <div className="w-2 h-px bg-outline-variant/40 shrink-0" />}
              <div className="flex items-center gap-0.5 shrink-0">
                <span
                  className={`w-5 h-5 flex items-center justify-center font-headline font-bold text-[10px] shrink-0 transition-colors ${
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
                  className={`font-label text-[9px] uppercase tracking-wider whitespace-nowrap ${
                    isActive ? "text-primary font-bold" : "text-on-surface-variant"
                  }`}
                >
                  {step.label}
                </span>
              </div>
            </div>
          );
        })}

        {/* Auto-saved timestamp */}
        {draftSavedAt && (
          <span className="ml-3 font-label text-[9px] text-on-surface-variant whitespace-nowrap">
            Saved {new Date(draftSavedAt).toLocaleTimeString()}
          </span>
        )}
      </div>

      {/* Navigation actions */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Back button on step 2 */}
        {!isFirst && (
          <button
            type="button"
            onClick={() => goToStep(1)}
            className="p-1.5 border border-outline-variant/30 text-on-surface-variant hover:bg-surface-container-low transition-colors"
            title="Previous step"
          >
            <Icon name="arrow_back" size={14} />
          </button>
        )}

        {/* Next button on step 1, Deploy/Save on step 2 */}
        {!isLast ? (
          <button
            type="button"
            onClick={handleNext}
            className="px-3 py-1.5 bg-primary text-on-primary font-label font-bold text-[10px] uppercase tracking-widest shadow-brutalist flex items-center gap-1"
          >
            Next <Icon name="arrow_forward" size={12} />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleDeploy}
            className="px-3 py-1.5 bg-primary text-on-primary font-label font-bold text-[10px] uppercase tracking-widest shadow-brutalist flex items-center gap-1"
          >
            <Icon name={isEdit ? "save" : "rocket_launch"} size={12} />
            {isEdit ? "Save Model" : "Deploy Model"}
          </button>
        )}

        {/* Exit button */}
        <button
          type="button"
          onClick={handleExit}
          className="p-1.5 text-on-surface-variant hover:text-error hover:bg-error/5 transition-colors border border-outline-variant/30"
          title="Exit wizard"
        >
          <Icon name="close" size={14} />
        </button>
      </div>
    </div>
  );
}
