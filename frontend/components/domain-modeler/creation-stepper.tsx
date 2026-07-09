"use client";

import { useState, useRef, useEffect } from "react";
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
  const goToStep2 = useModelCreationStore((s) => s.goToStep2);
  const deploy = useModelCreationStore((s) => s.deploy);
  const reset = useModelCreationStore((s) => s.reset);
  const setDeployVersion = useModelCreationStore((s) => s.setDeployVersion);
  const draftSavedAt = useModelCreationStore((s) => s.draftSavedAt);
  const saving = useModelCreationStore((s) => s.saving);

  const isEdit = mode === "edit";
  const modeParam = isEdit ? `edit&id=${modelId}` : "new";
  const isFirst = currentStep === 1;
  const isLast = currentStep === 2;

  const [showVersionPanel, setShowVersionPanel] = useState(false);
  const [version, setVersion] = useState("1.0.0");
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

  // Auto-focus version input when panel opens
  useEffect(() => {
    if (showVersionPanel && versionInputRef.current) {
      versionInputRef.current.focus();
      versionInputRef.current.select();
    }
  }, [showVersionPanel]);

  const goToStep = (step: CreationStep) => {
    const stepDef = STEPS[step - 1];
    router.push(`/models/domain-models/${stepDef.path}?mode=${modeParam}`);
  };

  const handleNext = async () => {
    // goToStep2 validates Step 1, POSTs the stub model to the backend, then
    // advances the store's currentStep.  We navigate to the events-actions
    // route only after the backend record is created so backendId is set.
    const result = await goToStep2();
    if (!result.valid) {
      toast.error(result.message, { duration: 4000 });
      return;
    }
    goToStep(2);
  };

  const handleConfirmDeploy = async () => {
    if (!version.trim()) return;
    if (saving) return;
    setDeployVersion(version.trim());
    const result = await deploy();
    if (!result.valid) {
      toast.error(result.message, { duration: 4000 });
      return;
    }
    setShowVersionPanel(false);
    toast.success(isEdit ? `Model saved as ${version}!` : `Model deployed as ${version}!`);
    router.push("/models/domain-models");
  };

  const handleExit = () => {
    reset();
    router.push("/models/domain-models");
  };

  return (
    <div className="flex items-center gap-3 bg-surface-container-lowest border-b border-outline/10 px-4 py-2 sm:px-6 overflow-x-auto scrollbar-none">
      {/* Step indicators */}
      <div className="flex items-center gap-1 flex-1 min-w-0">
        {STEPS.map((step, i) => {
          const isDone = step.num < currentStep;
          const isActive = step.num === currentStep;
          return (
            <div key={step.num} className="flex items-center">
              {i > 0 && (
                <div className={`w-4 sm:w-6 h-px mx-0.5 transition-colors duration-300 ${isDone ? "bg-primary/60" : "bg-outline/20"}`} />
              )}
              <div className={`relative flex items-center gap-1.5 px-2 py-1 sm:px-3 sm:py-1.5 rounded-md text-xs font-label font-medium whitespace-nowrap transition-all duration-200 ${
                isActive
                  ? "bg-primary text-on-primary shadow-sm"
                  : isDone
                    ? "bg-primary/8 text-primary hover:bg-primary/15"
                    : "text-on-surface-variant/60 hover:text-on-surface-variant hover:bg-surface-container-low"
              }`}>
                <span className={`w-4 h-4 flex items-center justify-center text-[10px] font-bold rounded-full shrink-0 ${
                  isActive
                    ? "bg-on-primary/20 text-on-primary"
                    : isDone
                      ? "bg-primary/15 text-primary"
                      : "bg-surface-container text-on-surface-variant/60"
                }`}>
                  {isDone ? "✓" : step.num}
                </span>
                <span>{step.label}</span>
              </div>
            </div>
          );
        })}

        {/* Auto-saved timestamp */}
        {draftSavedAt && (
          <span className="ml-3 font-label text-xs text-on-surface-variant whitespace-nowrap">
            Saved {new Date(draftSavedAt).toLocaleTimeString()}
          </span>
        )}
      </div>

      {/* Navigation actions */}
      <div className="flex items-center gap-1.5 shrink-0 ml-auto pl-3 border-l border-outline/10">
        {!isFirst && (
          <button
            type="button"
            onClick={() => goToStep(1)}
            className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container-low transition-colors"
            title="Previous step"
          >
            <Icon name="arrow_back" size={14} />
          </button>
        )}

        {!isLast ? (
          <button
            type="button"
            onClick={handleNext}
            disabled={saving}
            className="flex items-center gap-1 px-3 py-1.5 bg-primary text-on-primary font-label font-medium text-xs rounded-md shadow-sm hover:opacity-90 transition-all disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {saving ? <Icon name="progress_activity" size={12} className="animate-spin" /> : <Icon name="arrow_forward" size={12} />}
            {saving ? "Saving…" : "Next"}
          </button>
        ) : (
          /* Deploy button + version panel */
          <div className="relative" ref={panelRef}>
            <button
              type="button"
              onClick={() => setShowVersionPanel((v) => !v)}
              className="flex items-center gap-1 px-3 py-1.5 bg-primary text-on-primary font-label font-medium text-xs rounded-md shadow-sm hover:opacity-90 transition-all"
            >
              <Icon name={isEdit ? "save" : "rocket_launch"} size={12} />
              {isEdit ? "Save" : "Deploy"}
            </button>

            {/* Version input panel — drops below the button */}
            {showVersionPanel && (
              <div className="absolute top-full right-0 mt-2 z-50 bg-surface-container-lowest border border-outline/15 rounded-xl shadow-card-hover w-72 overflow-hidden">
                {/* Panel header */}
                <div className="flex items-center justify-between px-4 py-2.5 border-b border-outline/10 bg-surface-container-low/50">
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

                {/* Version input */}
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
                      onKeyDown={(e) => { if (e.key === "Enter") handleConfirmDeploy(); if (e.key === "Escape") setShowVersionPanel(false); }}
                      placeholder="e.g. 1.0.0"
                      className="w-full bg-surface-container-low border border-outline/20 focus:border-primary focus:ring-1 focus:ring-primary/20 text-on-surface font-mono text-sm px-3 py-2 rounded-lg outline-none transition-all"
                    />
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleConfirmDeploy}
                      disabled={!version.trim() || saving}
                      className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-primary text-on-primary font-label text-sm font-medium rounded-lg hover:opacity-90 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Icon name={isEdit ? "save" : "rocket_launch"} size={12} />
                      {isEdit ? "Save" : "Deploy"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowVersionPanel(false)}
                      className="px-3 py-2 text-on-surface-variant font-medium font-label text-sm hover:bg-surface-container-low rounded-lg transition-colors"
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
          onClick={handleExit}
          className="p-1.5 rounded-md text-on-surface-variant hover:text-error hover:bg-error/5 transition-colors"
          title="Exit wizard"
        >
          <Icon name="close" size={16} />
        </button>
      </div>
    </div>
  );
}
