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
  { num: 2, label: "Attribute Definition", path: "mapping" },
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
  const [version, setVersion] = useState("V1.0.0");
  const panelRef = useRef<HTMLDivElement>(null);
  const versionInputRef = useRef<HTMLInputElement>(null);

  // Close panel on outside click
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

  // Focus input when panel opens
  useEffect(() => {
    if (showVersionPanel) setTimeout(() => versionInputRef.current?.select(), 50);
  }, [showVersionPanel]);

  const goToStep = async (step: number) => {
    if (step > currentStep) {
      markStepComplete(currentStep as 1 | 2 | 3 | 4 | 5 | 6 | 7);
      await saveCurrentStep(currentStep);
      // Check if save failed — if so, stay on current step and show error toast
      const saveError = useSemanticModelStore.getState().wizardStepSaveError;
      if (saveError) {
        toast.error(saveError);
        return;
      }
      // Re-read modelId after ensureWizardModel may have updated it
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

    // Capture modelId and snapshot before deploy resets wizard state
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

    // Create a version record after successful deploy (non-blocking)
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
        // Version creation is non-blocking — deploy already succeeded
      }
    }

    setShowVersionPanel(false);
    toast.success(isEdit ? `Model saved as ${version}!` : `Model deployed as ${version}!`);
    router.push("/models/semantic");
  };

  return (
    <div className="flex items-center justify-between bg-surface-container-lowest border-b border-outline-variant/15 px-3 py-1.5 gap-2">
      {/* Step indicators — single row */}
      <div className="flex items-center gap-0 min-w-0 overflow-hidden">
        {STEPS.map((step, i) => {
          const isDone = step.num < currentStep;
          const isActive = step.num === currentStep;
          return (
            <div key={step.num} className="flex items-center">
              {i > 0 && <div className="w-2 h-px bg-outline-variant/40 shrink-0" />}
              <button type="button" onClick={() => goToStep(step.num)}
                className="flex items-center gap-0.5 group shrink-0" title={step.label}>
                <span className={`w-5 h-5 flex items-center justify-center font-headline font-bold text-[10px] shrink-0 transition-colors ${
                  isActive ? "bg-primary text-on-primary"
                    : isDone ? "bg-tertiary text-on-primary"
                    : "bg-surface-container-high text-on-surface-variant group-hover:bg-surface-dim"
                }`}>
                  {isDone ? "✓" : step.num}
                </span>
                {/* Show label only for active step on small screens, all on xl */}
                <span className={`font-label text-[9px] uppercase tracking-wider whitespace-nowrap ${
                  isActive ? "text-primary font-bold" : "text-on-surface-variant"
                }`}>
                  {step.label}
                </span>
              </button>
            </div>
          );
        })}
      </div>

      {/* Actions — only Back/Next + primary action */}
      <div className="flex items-center gap-1.5 shrink-0">
        {!isFirst && (
          <button type="button" onClick={() => goToStep(currentStep - 1)}
            className="p-1.5 border border-outline-variant/30 text-on-surface-variant hover:bg-surface-container-low transition-colors"
            title="Previous step">
            <Icon name="arrow_back" size={14} />
          </button>
        )}
        {!isLast ? (
          <button type="button" onClick={() => goToStep(currentStep + 1)}
            disabled={wizardStepSaving}
            className="px-3 py-1.5 bg-primary text-on-primary font-label font-bold text-[10px] uppercase tracking-widest shadow-brutalist flex items-center gap-1 disabled:opacity-60 disabled:cursor-wait">
            {wizardStepSaving
              ? <><Icon name="sync" size={12} className="animate-spin" /> Saving…</>
              : <>Next <Icon name="arrow_forward" size={12} /></>}
          </button>
        ) : (
          /* Deploy button + version panel */
          <div className="relative" ref={panelRef}>
            <button
              type="button"
              onClick={() => setShowVersionPanel((v) => !v)}
              className="px-3 py-1.5 bg-primary text-on-primary font-label font-bold text-[10px] uppercase tracking-widest shadow-brutalist flex items-center gap-1"
            >
              <Icon name={isEdit ? "save" : "rocket_launch"} size={12} />
              {isEdit ? "Save" : "Deploy"}
            </button>

            {/* Version input panel — drops below the button */}
            {showVersionPanel && (
              <div className="absolute top-full right-0 mt-1 z-50 bg-surface-container-lowest border border-outline-variant/30 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.4)] w-72">
                {/* Panel header */}
                <div className="flex items-center justify-between px-4 py-2.5 border-b border-outline-variant/15 bg-surface-container-low">
                  <div className="flex items-center gap-2">
                    <Icon name={isEdit ? "save" : "rocket_launch"} size={14} className="text-primary" />
                    <span className="font-label text-[10px] uppercase tracking-widest font-bold text-on-surface">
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

                {/* Version input */}
                <div className="px-4 py-4 flex flex-col gap-3">
                  <div>
                    <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant block mb-1.5">
                      Version
                    </label>
                    <input
                      ref={versionInputRef}
                      type="text"
                      value={version}
                      onChange={(e) => setVersion(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter") handleConfirmDeploy(); if (e.key === "Escape") setShowVersionPanel(false); }}
                      placeholder="e.g. V1.0.0"
                      className="w-full bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-mono text-sm px-2 py-1.5 outline-none transition-colors"
                    />
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleConfirmDeploy}
                      disabled={!validateVersionLabel(version)}
                      className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-primary text-on-primary font-label text-[10px] uppercase tracking-widest font-bold shadow-[2px_2px_0px_0px_rgba(196,197,216,0.4)] hover:shadow-none hover:translate-x-0.5 hover:translate-y-0.5 transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:translate-x-0 disabled:translate-y-0"
                    >
                      <Icon name={isEdit ? "save" : "rocket_launch"} size={12} />
                      {isEdit ? "Save" : "Deploy"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowVersionPanel(false)}
                      className="px-3 py-2 border border-outline-variant/30 text-on-surface-variant font-label text-[10px] uppercase tracking-widest hover:bg-surface-container-low transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        <button type="button" onClick={() => { resetWizard(); router.push("/models/semantic"); }}
          className="p-1.5 text-on-surface-variant hover:text-error hover:bg-error/5 transition-colors border border-outline-variant/30"
          title="Exit wizard">
          <Icon name="close" size={14} />
        </button>
      </div>
    </div>
  );
}
