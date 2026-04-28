"use client";

import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { useSemanticModelStore } from "@/stores/semantic-model-store";
import { toast } from "sonner";

const STEPS = [
  { num: 1, label: "Tables", path: "tables" },
  { num: 2, label: "Mapping", path: "mapping" },
  { num: 3, label: "Relations", path: "relations" },
  { num: 4, label: "Rules", path: "rules" },
  { num: 5, label: "Metrics", path: "metrics" },
  { num: 6, label: "Security", path: "security" },
  { num: 7, label: "Validation", path: "validation" },
];

interface SemanticWizardStepperProps {
  currentStep: number;
}

export function SemanticWizardStepper({ currentStep }: SemanticWizardStepperProps) {
  const router = useRouter();
  const wizardMode = useSemanticModelStore((s) => s.wizardMode);
  const wizardModelId = useSemanticModelStore((s) => s.wizardModelId);
  const setWizardStep = useSemanticModelStore((s) => s.setWizardStep);
  const saveWizard = useSemanticModelStore((s) => s.saveWizard);
  const deployWizard = useSemanticModelStore((s) => s.deployWizard);
  const resetWizard = useSemanticModelStore((s) => s.resetWizard);

  const isEdit = wizardMode === "edit";
  const modeParam = isEdit ? `edit&id=${wizardModelId}` : "new";

  const goToStep = (step: number) => {
    setWizardStep(step);
    const s = STEPS[step - 1];
    router.push(`/models/semantic/${s.path}?mode=${modeParam}`);
  };

  const prevStep = currentStep > 1 ? currentStep - 1 : null;
  const nextStep = currentStep < 7 ? currentStep + 1 : null;

  const handleSaveDraft = () => {
    saveWizard();
    toast.success("Draft saved");
  };

  const handleDeploy = () => {
    deployWizard();
    toast.success(isEdit ? "Model saved!" : "Model deployed!");
    router.push("/models/semantic");
  };

  const handleCancel = () => {
    resetWizard();
    router.push("/models/semantic");
  };

  return (
    <div className="flex items-center justify-between bg-surface-container-lowest border border-outline-variant/15 px-6 py-3 mb-6 shadow-brutalist">
      {/* Step indicators */}
      <div className="flex items-center gap-1">
        {STEPS.map((step, i) => {
          const isDone = step.num < currentStep;
          const isActive = step.num === currentStep;
          return (
            <div key={step.num} className="flex items-center gap-1">
              {i > 0 && <div className="w-4 h-px bg-outline-variant mx-0.5" />}
              <button
                type="button"
                onClick={() => goToStep(step.num)}
                className="flex items-center gap-1.5 group"
              >
                <span className={`w-6 h-6 flex items-center justify-center font-headline font-bold text-xs shrink-0 ${
                  isActive ? "bg-primary text-on-primary"
                    : isDone ? "bg-tertiary text-on-primary"
                    : "bg-surface-container-high text-on-surface-variant group-hover:bg-surface-dim"
                }`}>
                  {isDone ? "✓" : step.num}
                </span>
                <span className={`font-label text-[10px] uppercase tracking-widest whitespace-nowrap hidden xl:inline ${
                  isActive ? "text-primary font-bold" : "text-on-surface-variant"
                }`}>
                  {step.label}
                </span>
              </button>
            </div>
          );
        })}
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2 shrink-0">
        <button type="button" onClick={handleCancel}
          className="px-3 py-2 border border-outline-variant/40 text-on-surface font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest hover:bg-surface-container-low transition-colors">
          Cancel
        </button>
        {!isEdit && (
          <button type="button" onClick={handleSaveDraft}
            className="px-3 py-2 border border-outline-variant/40 text-on-surface font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest hover:bg-surface-container-low transition-colors">
            Save Draft
          </button>
        )}
        {prevStep && (
          <button type="button" onClick={() => goToStep(prevStep)}
            className="px-3 py-2 border border-outline-variant/40 text-on-surface font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest hover:bg-surface-container-low transition-colors">
            Back
          </button>
        )}
        {nextStep && (
          <button type="button" onClick={() => goToStep(nextStep)}
            className="px-4 py-2 bg-primary text-on-primary font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist flex items-center gap-1">
            Next <Icon name="arrow_forward" size={14} />
          </button>
        )}
        {currentStep === 7 && (
          <button type="button" onClick={handleDeploy}
            className="px-4 py-2 bg-primary text-on-primary font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist flex items-center gap-1">
            <Icon name={isEdit ? "save" : "rocket_launch"} size={14} />
            {isEdit ? "Save Model" : "Deploy Model"}
          </button>
        )}
      </div>
    </div>
  );
}
