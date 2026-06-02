"use client";

import React from "react";
import { Icon } from "@/components/ui/icon";
import { usePipelineValidationStore } from "@/stores/pipeline-validation-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";

const ROW_LIMIT_OPTIONS = [1, 5, 10, 50, 100];

/**
 * Dry Run Config Sidebar — right-side panel for configuring and running dry-run.
 */
export function DryRunConfigSidebar() {
  const {
    dryRunSidebarOpen,
    closeDryRunSidebar,
    dryRunMode,
    setDryRunMode,
    dryRunRowLimit,
    setDryRunRowLimit,
    dryRunScope,
    setDryRunScope,
    dryRunLoading,
    runDryRun,
  } = usePipelineValidationStore();

  const currentPipelineId = usePipelineBuilderStore((s) => s.currentPipelineId);

  if (!dryRunSidebarOpen) return null;

  const handleRunDryRun = () => {
    if (!currentPipelineId) return;
    runDryRun(currentPipelineId);
  };

  return (
    <div className="absolute top-[64px] right-3 bottom-3 z-40 w-[340px] bg-surface-container-lowest/95 backdrop-blur-sm border border-outline/40 rounded-2xl shadow-lg overflow-hidden flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-outline-variant/50">
        <div className="flex items-center gap-2">
          <Icon name="science" size={20} className="text-primary" />
          <h3 className="font-headline text-sm text-on-surface">Dry Run</h3>
        </div>
        <button
          type="button"
          onClick={closeDryRunSidebar}
          className="p-1 rounded hover:bg-surface-container-high transition-colors"
          aria-label="Close"
        >
          <Icon name="close" size={18} />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-5">
        {/* Mode */}
        <div>
          <label className="text-xs font-medium text-on-surface-variant uppercase tracking-wide">Mode</label>
          <div className="mt-2 space-y-2">
            <label className="flex items-start gap-2 cursor-pointer p-2 rounded-lg hover:bg-surface-container-high transition-colors">
              <input
                type="radio"
                name="mode"
                checked={dryRunMode === "sample"}
                onChange={() => setDryRunMode("sample")}
                className="accent-primary mt-0.5"
              />
              <div>
                <span className="text-sm text-on-surface font-medium">Sample</span>
                <p className="text-xs text-on-surface-variant">Execute with limited rows. Shows real data preview.</p>
              </div>
            </label>
            <label className="flex items-start gap-2 cursor-pointer p-2 rounded-lg hover:bg-surface-container-high transition-colors">
              <input
                type="radio"
                name="mode"
                checked={dryRunMode === "validate"}
                onChange={() => setDryRunMode("validate")}
                className="accent-primary mt-0.5"
              />
              <div>
                <span className="text-sm text-on-surface font-medium">Validate</span>
                <p className="text-xs text-on-surface-variant">EXPLAIN on runtime. Catches permission/schema errors.</p>
              </div>
            </label>
            <label className="flex items-start gap-2 cursor-pointer p-2 rounded-lg hover:bg-surface-container-high transition-colors">
              <input
                type="radio"
                name="mode"
                checked={dryRunMode === "compile"}
                onChange={() => setDryRunMode("compile")}
                className="accent-primary mt-0.5"
              />
              <div>
                <span className="text-sm text-on-surface font-medium">Compile</span>
                <p className="text-xs text-on-surface-variant">Generate SQL only. No runtime connection needed.</p>
              </div>
            </label>
          </div>
        </div>

        {/* Row Limit (only for sample mode) */}
        {dryRunMode === "sample" && (
          <div>
            <label className="text-xs font-medium text-on-surface-variant uppercase tracking-wide">Row Limit</label>
            <select
              value={dryRunRowLimit}
              onChange={(e) => setDryRunRowLimit(Number(e.target.value))}
              className="mt-2 w-full px-3 py-2 text-sm bg-surface-container-low border border-outline-variant/50 rounded-lg text-on-surface"
            >
              {ROW_LIMIT_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>{opt} rows</option>
              ))}
            </select>
          </div>
        )}

        {/* Scope */}
        <div>
          <label className="text-xs font-medium text-on-surface-variant uppercase tracking-wide">Scope</label>
          <div className="mt-2 space-y-1.5">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="dryRunScope"
                checked={dryRunScope === "pipeline"}
                onChange={() => setDryRunScope("pipeline")}
                className="accent-primary"
              />
              <span className="text-sm text-on-surface">All Nodes</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="dryRunScope"
                checked={dryRunScope === "node"}
                onChange={() => setDryRunScope("node")}
                className="accent-primary"
              />
              <span className="text-sm text-on-surface">Selected Node Only</span>
            </label>
          </div>
        </div>

        {/* Info box */}
        <div className="p-3 bg-surface-container-low rounded-lg border border-outline-variant/30">
          <div className="flex items-start gap-2">
            <Icon name="info" size={16} className="text-on-surface-variant mt-0.5" />
            <p className="text-xs text-on-surface-variant">
              {dryRunMode === "sample" && "Sample mode executes the pipeline with limited rows. Writes go to temporary tables."}
              {dryRunMode === "validate" && "Validate mode sends SQL to the runtime for EXPLAIN without executing. No data moves."}
              {dryRunMode === "compile" && "Compile mode generates SQL locally. No runtime connection required."}
            </p>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="px-4 py-3 border-t border-outline-variant/50">
        <button
          type="button"
          onClick={handleRunDryRun}
          disabled={dryRunLoading || !currentPipelineId}
          className="w-full py-2.5 px-4 bg-primary text-on-primary rounded-lg font-medium text-sm hover:opacity-90 disabled:opacity-50 transition-opacity flex items-center justify-center gap-2"
        >
          {dryRunLoading ? (
            <>
              <Icon name="progress_activity" size={16} className="animate-spin" />
              Running...
            </>
          ) : (
            <>
              <Icon name="science" size={16} />
              Run Dry Run
            </>
          )}
        </button>
      </div>
    </div>
  );
}
