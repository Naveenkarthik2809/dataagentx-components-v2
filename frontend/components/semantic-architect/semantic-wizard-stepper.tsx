"use client";

import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { useSemanticModelStore } from "@/stores/semantic-model-store";
import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";
import { toast } from "sonner";

const STEPS = [
  { num: 1, label: "Entities", path: "tables" },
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
  const deployWizard = useSemanticModelStore((s) => s.deployWizard);
  const resetWizard = useSemanticModelStore((s) => s.resetWizard);
  const markStepComplete = useSemanticArchitectStore((s) => s.markStepComplete);
  const setArchitectStep = useSemanticArchitectStore((s) => s.setStep);

  const isEdit = wizardMode === "edit";
  const modeParam = isEdit ? `edit&id=${wizardModelId}` : "new";
  const isLast = currentStep === 7;
  const isFirst = currentStep === 1;

  const goToStep = (step: number) => {
    if (step > currentStep) {
      markStepComplete(currentStep as 1 | 2 | 3 | 4 | 5 | 6 | 7);
    }
    setWizardStep(step);
    setArchitectStep(step as 1 | 2 | 3 | 4 | 5 | 6 | 7);
    router.push(`/models/semantic/${STEPS[step - 1].path}?mode=${modeParam}`);
  };

  const handleDeploy = () => {
    deployWizard();
    toast.success(isEdit ? "Model saved!" : "Model deployed!");
    router.push("/models/semantic");
  };

  return (
    <div className="flex items-center justify-between bg-surface-container-lowest border border-outline-variant/15 px-4 py-2.5 mb-6 shadow-brutalist gap-4 overflow-x-auto">
      {/* Step indicators — scrollable on small screens */}
      <div className="flex items-center gap-0.5 shrink-0">
        {STEPS.map((step, i) => {
          const isDone = step.num < currentStep;
          const isActive = step.num === currentStep;
          return (
            <div key={step.num} className="flex items-center">
              {i > 0 && <div className="w-3 h-px bg-outline-variant/40 shrink-0" />}
              <button type="button" onClick={() => goToStep(step.num)}
                className="flex items-center gap-1 group shrink-0" title={step.label}>
                <span className={`w-6 h-6 flex items-center justify-center font-headline font-bold text-[11px] shrink-0 transition-colors ${
                  isActive ? "bg-primary text-on-primary"
                    : isDone ? "bg-tertiary text-on-primary"
                    : "bg-surface-container-high text-on-surface-variant group-hover:bg-surface-dim"
                }`}>
                  {isDone ? "✓" : step.num}
                </span>
                {/* Show label only for active step on small screens, all on xl */}
                <span className={`font-label text-[10px] uppercase tracking-widest whitespace-nowrap ${
                  isActive ? "text-primary font-bold inline" : "text-on-surface-variant hidden xl:inline"
                }`}>
                  {step.label}
                </span>
              </button>
            </div>
          );
        })}
      </div>

      {/* Actions — only Back/Next + primary action */}
      <div className="flex items-center gap-2 shrink-0">
        {!isFirst && (
          <button type="button" onClick={() => goToStep(currentStep - 1)}
            className="p-2 border border-outline-variant/30 text-on-surface-variant hover:bg-surface-container-low transition-colors"
            title="Previous step">
            <Icon name="arrow_back" size={16} />
          </button>
        )}
        {!isLast ? (
          <button type="button" onClick={() => goToStep(currentStep + 1)}
            className="px-4 py-2 bg-primary text-on-primary font-label font-bold text-xs uppercase tracking-widest shadow-brutalist flex items-center gap-1.5">
            Next <Icon name="arrow_forward" size={14} />
          </button>
        ) : (
          <button type="button" onClick={handleDeploy}
            className="px-4 py-2 bg-primary text-on-primary font-label font-bold text-xs uppercase tracking-widest shadow-brutalist flex items-center gap-1.5">
            <Icon name={isEdit ? "save" : "rocket_launch"} size={14} />
            {isEdit ? "Save" : "Deploy"}
          </button>
        )}
        <button type="button" onClick={() => { resetWizard(); router.push("/models/semantic"); }}
          className="p-2 text-on-surface-variant hover:text-error hover:bg-error/5 transition-colors border border-outline-variant/30"
          title="Exit wizard">
          <Icon name="close" size={16} />
        </button>
      </div>
    </div>
  );
}
