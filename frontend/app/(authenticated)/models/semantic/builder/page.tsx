"use client";

import { PermissionGate } from "@/components/ui/permission-gate";
import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";
import { StepNavigator } from "@/components/semantic-architect/step-navigator";
import { StepTables } from "@/components/semantic-architect/step-tables";
import { StepMapping } from "@/components/semantic-architect/step-mapping";
import { StepRelations } from "@/components/semantic-architect/step-relations";
import { StepRules } from "@/components/semantic-architect/step-rules";
import { StepMetrics } from "@/components/semantic-architect/step-metrics";
import { StepSecurity } from "@/components/semantic-architect/step-security";
import { StepValidation } from "@/components/semantic-architect/step-validation";
import { Icon } from "@/components/ui/icon";
import { toast } from "sonner";

const BUTTON_BASE =
  "px-4 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest";

function StepContent({ step }: { step: number }) {
  switch (step) {
    case 1:
      return <StepTables />;
    case 2:
      return <StepMapping />;
    case 3:
      return <StepRelations />;
    case 4:
      return <StepRules />;
    case 5:
      return <StepMetrics />;
    case 6:
      return <StepSecurity />;
    case 7:
      return <StepValidation />;
    default:
      return null;
  }
}

export default function SemanticArchitectBuilderPage() {
  const currentStep = useSemanticArchitectStore((s) => s.currentStep);
  const nextStep = useSemanticArchitectStore((s) => s.nextStep);
  const prevStep = useSemanticArchitectStore((s) => s.prevStep);
  const getStepValidation = useSemanticArchitectStore((s) => s.getStepValidation);

  const handleDeploy = () => {
    const { valid, pending } = getStepValidation();
    if (valid) {
      toast.success("Model deployed successfully");
    } else {
      toast.error("Complete the pending steps before deploying", {
        duration: 5000,
      });
    }
  };

  return (
    <PermissionGate resource="models.semantic" action="view">
      <div className="flex flex-col h-[calc(100vh-var(--topbar-height)-var(--content-padding))]">
        <StepNavigator />

        <div className="flex-1 min-h-0 overflow-hidden mt-4">
          <StepContent step={currentStep} />
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-outline-variant">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={currentStep === 1}
              onClick={prevStep}
              className={`${BUTTON_BASE} bg-surface-container-low text-on-surface-variant ${
                currentStep === 1 ? "opacity-50 cursor-not-allowed" : ""
              }`}
            >
              <span className="flex items-center gap-1">
                <Icon name="chevron_left" size={16} />
                Previous
              </span>
            </button>
            <button
              type="button"
              disabled={currentStep === 7}
              onClick={nextStep}
              className={`${BUTTON_BASE} bg-surface-container-low text-on-surface-variant ${
                currentStep === 7 ? "opacity-50 cursor-not-allowed" : ""
              }`}
            >
              <span className="flex items-center gap-1">
                Next
                <Icon name="chevron_right" size={16} />
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => toast.success("Draft saved")}
              className={`${BUTTON_BASE} border border-outline-variant bg-surface text-on-surface`}
            >
              Save Draft
            </button>
            <PermissionGate resource="models.semantic" action="execute">
              <button
                type="button"
                onClick={handleDeploy}
                className={`${BUTTON_BASE} bg-primary text-on-primary`}
              >
                Deploy Model
              </button>
            </PermissionGate>
          </div>
        </div>
      </div>
    </PermissionGate>
  );
}
