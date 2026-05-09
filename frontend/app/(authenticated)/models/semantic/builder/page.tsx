"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
    case 1: return <StepTables />;
    case 2: return <StepMapping />;
    case 3: return <StepRelations />;
    case 4: return <StepRules />;
    case 5: return <StepMetrics />;
    case 6: return <StepSecurity />;
    case 7: return <StepValidation />;
    default: return null;
  }
}

export default function SemanticArchitectBuilderPage() {
  const router = useRouter();
  const currentStep = useSemanticArchitectStore((s) => s.currentStep);
  const nextStep = useSemanticArchitectStore((s) => s.nextStep);
  const prevStep = useSemanticArchitectStore((s) => s.prevStep);
  const getStepValidation = useSemanticArchitectStore((s) => s.getStepValidation);
  const saveDraft = useSemanticArchitectStore((s) => s.saveDraft);
  const markStepComplete = useSemanticArchitectStore((s) => s.markStepComplete);
  const deployModel = useSemanticArchitectStore((s) => s.deployModel);
  const draftSavedAt = useSemanticArchitectStore((s) => s.draftSavedAt);
  const [draftMsg, setDraftMsg] = useState("");

  const handleSaveDraft = useCallback(() => {
    saveDraft();
    markStepComplete(currentStep);
    setDraftMsg("Draft saved!");
    toast.success("Draft saved — you can continue later from the Semantic page");
    setTimeout(() => setDraftMsg(""), 2000);
  }, [saveDraft, markStepComplete, currentStep]);

  const handleNext = useCallback(() => {
    markStepComplete(currentStep);
    nextStep();
  }, [markStepComplete, currentStep, nextStep]);

  const handleDeploy = useCallback(() => {
    const { valid, pending } = getStepValidation();
    if (valid) {
      deployModel("New Semantic Model");
      toast.success("Model deployed successfully!");
      router.push("/models/semantic");
    } else {
      toast.error("Complete all steps before deploying", { duration: 5000 });
    }
  }, [getStepValidation, deployModel, router]);

  const isLastStep = currentStep === 7;
  const isFirstStep = currentStep === 1;

  return (
    <PermissionGate resource="models.semantic" action="view">
      <div className="flex flex-col h-[calc(100vh-var(--topbar-height)-var(--content-padding))] mt-4">
        {/* Back route — with spacing */}
        <Link
          href="/models/semantic"
          className="flex items-center gap-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-primary hover:underline self-start"
        >
          <Icon name="arrow_back" size={16} />
          MODELS / SEMANTIC
        </Link>

        {/* Spacer between back route and step navigator */}
        <div className="mt-2" />

        <StepNavigator />

        <div className="flex-1 min-h-0 overflow-hidden mt-2">
          <StepContent step={currentStep} />
        </div>

        {/* Bottom bar */}
        <div className="flex items-center justify-between pt-3 border-t border-outline-variant">
          <div className="flex items-center gap-2">
            <button type="button" disabled={isFirstStep} onClick={prevStep}
              className={`${BUTTON_BASE} bg-surface-container-low text-on-surface-variant flex items-center gap-1 ${isFirstStep ? "opacity-50 cursor-not-allowed" : ""}`}>
              <Icon name="chevron_left" size={16} />
              Previous
            </button>
            <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
              STEP {currentStep} of 7
            </span>
            {draftSavedAt && (
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant ml-4">
                Last saved: {new Date(draftSavedAt).toLocaleTimeString()}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {draftMsg && (
              <span className="font-label text-[length:var(--text-label-sm)] text-tertiary">{draftMsg}</span>
            )}
            <button type="button" onClick={handleSaveDraft}
              className={`${BUTTON_BASE} border border-outline-variant bg-surface text-on-surface`}>
              Save Draft
            </button>
            {isLastStep ? (
              <PermissionGate resource="models.semantic" action="execute">
                <button type="button" onClick={handleDeploy}
                  className={`${BUTTON_BASE} bg-primary text-on-primary shadow-brutalist`}>
                  Deploy Model
                </button>
              </PermissionGate>
            ) : (
              <button type="button" onClick={handleNext}
                className={`${BUTTON_BASE} bg-primary text-on-primary shadow-brutalist flex items-center gap-1`}>
                Next
                <Icon name="chevron_right" size={16} />
              </button>
            )}
          </div>
        </div>
      </div>
    </PermissionGate>
  );
}
