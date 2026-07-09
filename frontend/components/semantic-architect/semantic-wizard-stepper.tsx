"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { useSemanticModelStore } from "@/stores/semantic-model-store";
import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";
import { validateVersionLabel } from "@/lib/semantic-architect/validators";
import { apiClient } from "@/lib/api/client";
import { toast } from "sonner";

const STEPS = [
  { num: 1, label: "Entities", path: "tables" },
  { num: 2, label: "Attributes", path: "mapping" },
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

  const wizardStepSaving = useSemanticModelStore((s) => s.wizardStepSaving);
  const saveCurrentStep = useSemanticModelStore((s) => s.saveCurrentStep);

  const isEdit = wizardMode === "edit";
  const modeParam = isEdit ? `edit&id=${wizardModelId}` : "new";
  const isLast = currentStep === 7;
  const isFirst = currentStep === 1;

  const [showVersionPanel, setShowVersionPanel] = useState(false);
  const [version, setVersion] = useState("1.0.0");
  const panelRef = useRef<HTMLDivElement>(null);
  const versionInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!showVersionPanel) return;
    const handleOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setShowVersionPanel(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [showVersionPanel]);

  useEffect(() => {
    if (showVersionPanel) setTimeout(() => versionInputRef.current?.select(), 50);
  }, [showVersionPanel]);

  const goToStep = async (step: number) => {
    if (step > currentStep) {
      markStepComplete(currentStep as 1 | 2 | 3 | 4 | 5 | 6 | 7);
      await saveCurrentStep(currentStep);
      const saveError = useSemanticModelStore.getState().wizardStepSaveError;
      if (saveError) {
        toast.error(saveError);
        return;
      }
      const updatedModelId = useSemanticModelStore.getState().wizardModelId;
      const updatedModeParam = isEdit ? `edit&id=${updatedModelId}` : "new";
      setWizardStep(step);
      setArchitectStep(step as 1 | 2 | 3 | 4 | 5 | 6 | 7);
      router.push(`/models/semantic/${STEPS[step - 1].path}?mode=${updatedModeParam}`);
    } else {
      setWizardStep(step);
      setArchitectStep(step as 1 | 2 | 3 | 4 | 5 | 6 | 7);
      router.push(`/models/semantic/${STEPS[step - 1].path}?mode=${modeParam}`);
    }
  };

  const handleConfirmDeploy = async () => {
    if (!validateVersionLabel(version)) return;

    const modelId = useSemanticModelStore.getState().wizardModelId;
    const state = useSemanticModelStore.getState();
    const snapshot = modelId
      ? {
          tables: state.modelTables[modelId] ?? [],
          mappings: state.modelMappings[modelId] ?? [],
          relations: state.modelRelations[modelId] ?? [],
          validation_rules: state.modelRules[modelId] ?? [],
          metrics: state.modelMetrics[modelId] ?? [],
          security: {
            rls: state.modelRls[modelId] ?? [],
            masking: state.modelMasking[modelId] ?? [],
          },
        }
      : null;

    const result = await deployWizard(version.trim(), wizardMode);
    if (!result || !result.success) {
      setShowVersionPanel(false);
      const deployError = useSemanticModelStore.getState().wizardDeployError;
      toast.error(deployError || "Deployment failed");
      return;
    }

    if (modelId && snapshot) {
      try {
        await apiClient.post("/versions", {
          model_id: modelId,
          model_type: "semantic",
          version_number: version.trim(),
          description: isEdit ? `Saved version ${version.trim()}` : `Deployed version ${version.trim()}`,
          snapshot,
        });
      } catch {
        // Version creation is non-blocking
      }
    }

    setShowVersionPanel(false);
    toast.success(isEdit ? `Model saved as ${version}!` : `Model deployed as ${version}!`);
    router.push("/models/semantic");
  };

  return (
    <div className="flex items-center gap-3 bg-surface-container-lowest border-b border-outline/10 px-4 py-2 sm:px-6 overflow-x-auto scrollbar-none">
      {/* Step tabs */}
      <div className="flex items-center gap-1 flex-1 min-w-0">
        {STEPS.map((step, i) => {
          const isDone = step.num < currentStep;
          const isActive = step.num === currentStep;

          return (
            <div key={step.num} className="flex items-center">
              {/* Connector line */}
              {i > 0 && (
                <div
                  className={`w-4 sm:w-6 h-px mx-0.5 transition-colors duration-300 ${
                    isDone ? "bg-primary/60" : "bg-outline/20"
                  }`}
                />
              )}

              {/* Step chip */}
              <button
                type="button"
                onClick={() => goToStep(step.num)}
                title={step.label}
                className={`relative flex items-center gap-1.5 px-2 py-1 sm:px-3 sm:py-1.5 rounded-md text-xs font-label font-medium whitespace-nowrap transition-all duration-200 ${
                  isActive
                    ? "bg-primary text-on-primary shadow-sm"
                    : isDone
                      ? "bg-primary/8 text-primary hover:bg-primary/15"
                      : "text-on-surface-variant/60 hover:text-on-surface-variant hover:bg-surface-container-low"
                }`}
              >
                {/* Number or check */}
                <span
                  className={`w-4 h-4 flex items-center justify-center text-[10px] font-bold rounded-full shrink-0 ${
                    isActive
                      ? "bg-on-primary/20 text-on-primary"
                      : isDone
                        ? "bg-primary/15 text-primary"
                        : "bg-surface-container text-on-surface-variant/60"
                  }`}
                >
                  {isDone ? "✓" : step.num}
                </span>

                {/* Label — hidden on small screens for non-active */}
                <span className={`${isActive ? "inline" : "hidden sm:inline"}`}>
                  {step.label}
                </span>
              </button>
            </div>
          );
        })}
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1.5 shrink-0 ml-auto pl-3 border-l border-outline/10">
        {!isFirst && (
          <button
            type="button"
            onClick={() => goToStep(currentStep - 1)}
            className="p-1.5 rounded-md text-on-surface-variant hover:bg-surface-container-low transition-colors"
            title="Previous step"
          >
            <Icon name="arrow_back" size={16} />
          </button>
        )}

        {!isLast ? (
          <button
            type="button"
            onClick={() => goToStep(currentStep + 1)}
            disabled={wizardStepSaving}
            className="flex items-center gap-1 px-3 py-1.5 bg-primary text-on-primary font-label font-medium text-xs rounded-md shadow-sm hover:opacity-90 transition-all disabled:opacity-60 disabled:cursor-wait"
          >
            {wizardStepSaving ? (
              <>
                <Icon name="sync" size={13} className="animate-spin" />
                <span>Saving…</span>
              </>
            ) : (
              <>
                <span>Next</span>
                <Icon name="arrow_forward" size={13} />
              </>
            )}
          </button>
        ) : (
          <div className="relative" ref={panelRef}>
            <button
              type="button"
              onClick={() => setShowVersionPanel((v) => !v)}
              className="flex items-center gap-1 px-3 py-1.5 bg-primary text-on-primary font-label font-medium text-xs rounded-md shadow-sm hover:opacity-90 transition-all"
            >
              <Icon name={isEdit ? "save" : "rocket_launch"} size={13} />
              <span>{isEdit ? "Save" : "Deploy"}</span>
            </button>

            {showVersionPanel && (
              <div className="absolute top-full right-0 mt-2 z-50 bg-surface-container-lowest border border-outline/15 rounded-lg shadow-card-hover w-72 overflow-hidden">
                <div className="flex items-center justify-between px-4 py-2.5 border-b border-outline/10 bg-surface-container-low/40">
                  <div className="flex items-center gap-2">
                    <Icon name={isEdit ? "save" : "rocket_launch"} size={14} className="text-primary" />
                    <span className="text-xs font-medium text-on-surface">
                      {isEdit ? "Save Version" : "Deploy Model"}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowVersionPanel(false)}
                    className="text-on-surface-variant hover:text-on-surface transition-colors"
                  >
                    <Icon name="close" size={14} />
                  </button>
                </div>

                <div className="px-4 py-4 flex flex-col gap-3">
                  <div>
                    <label className="text-xs font-medium text-on-surface-variant block mb-1.5">
                      Version
                    </label>
                    <input
                      ref={versionInputRef}
                      type="text"
                      value={version}
                      onChange={(e) => setVersion(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleConfirmDeploy();
                        if (e.key === "Escape") setShowVersionPanel(false);
                      }}
                      placeholder="e.g. 1.0.0"
                      className="w-full bg-surface-container-low border border-outline/20 focus:border-primary focus:ring-1 focus:ring-primary/20 text-on-surface font-mono text-sm px-3 py-2 rounded-md outline-none transition-all"
                    />
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleConfirmDeploy}
                      disabled={!validateVersionLabel(version)}
                      className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-primary text-on-primary font-label text-sm font-medium rounded-md hover:opacity-90 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Icon name={isEdit ? "save" : "rocket_launch"} size={13} />
                      {isEdit ? "Save" : "Deploy"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowVersionPanel(false)}
                      className="px-3 py-2 text-on-surface-variant font-medium font-label text-sm hover:bg-surface-container-low rounded-md transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => { resetWizard(); router.push("/models/semantic"); }}
          className="p-1.5 rounded-md text-on-surface-variant hover:text-error hover:bg-error/5 transition-colors"
          title="Exit wizard"
        >
          <Icon name="close" size={16} />
        </button>
      </div>
    </div>
  );
}
