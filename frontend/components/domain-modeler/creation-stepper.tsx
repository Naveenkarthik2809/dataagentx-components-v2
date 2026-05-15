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

        {!isLast ? (
          <button
            type="button"
            onClick={handleNext}
            disabled={saving}
            className="px-3 py-1.5 bg-primary text-on-primary font-label font-bold text-[10px] uppercase tracking-widest shadow-brutalist flex items-center gap-1 disabled:opacity-60 disabled:cursor-not-allowed"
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
                      placeholder="e.g. 1.0.0"
                      className="w-full bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-mono text-sm px-2 py-1.5 outline-none transition-colors"
                    />
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleConfirmDeploy}
                      disabled={!version.trim() || saving}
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
