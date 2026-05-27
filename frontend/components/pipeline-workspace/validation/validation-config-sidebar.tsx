"use client";

import React from "react";
import { Icon } from "@/components/ui/icon";
import { usePipelineValidationStore } from "@/stores/pipeline-validation-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";

const ALL_RULES = [
  { id: "config_complete", label: "Config Completeness", description: "Required fields present" },
  { id: "sql_syntax", label: "SQL Syntax", description: "Balanced parens, unclosed strings" },
  { id: "sql_dangerous_operations", label: "Dangerous Operations", description: "DROP without IF EXISTS, DELETE without WHERE" },
  { id: "graph_no_cycles", label: "Graph Cycles", description: "No cycles in the DAG" },
  { id: "graph_connected", label: "Graph Connectivity", description: "All nodes reachable" },
  { id: "graph_has_output", label: "Has Output", description: "Pipeline has a destination" },
  { id: "connection_exists", label: "Connection Validity", description: "Source connections exist" },
  { id: "node_label", label: "Node Labels", description: "Meaningful node names" },
];

/**
 * Validation Config Sidebar — right-side panel for configuring and running validation.
 */
export function ValidationConfigSidebar() {
  const {
    validationSidebarOpen,
    closeValidationSidebar,
    validationScope,
    setValidationScope,
    validationRules,
    setValidationRules,
    validationSeverityFilter,
    setValidationSeverityFilter,
    validationLoading,
    runValidation,
  } = usePipelineValidationStore();

  const currentPipelineId = usePipelineBuilderStore((s) => s.currentPipelineId);

  if (!validationSidebarOpen) return null;

  const handleToggleRule = (ruleId: string) => {
    if (validationRules.includes(ruleId)) {
      setValidationRules(validationRules.filter((r) => r !== ruleId));
    } else {
      setValidationRules([...validationRules, ruleId]);
    }
  };

  const handleToggleSeverity = (severity: "error" | "warning" | "info") => {
    if (validationSeverityFilter.includes(severity)) {
      setValidationSeverityFilter(validationSeverityFilter.filter((s) => s !== severity));
    } else {
      setValidationSeverityFilter([...validationSeverityFilter, severity]);
    }
  };

  const handleRunValidation = () => {
    if (!currentPipelineId) return;
    runValidation(currentPipelineId);
  };

  return (
    <div className="absolute top-[64px] right-3 bottom-3 z-40 w-[340px] bg-surface-container-lowest/95 backdrop-blur-sm border border-outline/40 rounded-2xl shadow-lg overflow-hidden flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-outline-variant/50">
        <div className="flex items-center gap-2">
          <Icon name="verified" size={20} className="text-primary" />
          <h3 className="font-headline text-sm text-on-surface">Validation</h3>
        </div>
        <button
          type="button"
          onClick={closeValidationSidebar}
          className="p-1 rounded hover:bg-surface-container-high transition-colors"
          aria-label="Close"
        >
          <Icon name="close" size={18} />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-5">
        {/* Scope */}
        <div>
          <label className="text-xs font-medium text-on-surface-variant uppercase tracking-wide">Scope</label>
          <div className="mt-2 space-y-1.5">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="scope"
                checked={validationScope === "pipeline"}
                onChange={() => setValidationScope("pipeline")}
                className="accent-primary"
              />
              <span className="text-sm text-on-surface">Full Pipeline</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="scope"
                checked={validationScope === "node"}
                onChange={() => setValidationScope("node")}
                className="accent-primary"
              />
              <span className="text-sm text-on-surface">Selected Node Only</span>
            </label>
          </div>
        </div>

        {/* Rules */}
        <div>
          <label className="text-xs font-medium text-on-surface-variant uppercase tracking-wide">Rules</label>
          <div className="mt-2 space-y-1.5">
            {ALL_RULES.map((rule) => (
              <label key={rule.id} className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={validationRules.includes(rule.id)}
                  onChange={() => handleToggleRule(rule.id)}
                  className="accent-primary mt-0.5"
                />
                <div>
                  <span className="text-sm text-on-surface">{rule.label}</span>
                  <p className="text-xs text-on-surface-variant">{rule.description}</p>
                </div>
              </label>
            ))}
          </div>
        </div>

        {/* Severity Filter */}
        <div>
          <label className="text-xs font-medium text-on-surface-variant uppercase tracking-wide">Show Severity</label>
          <div className="mt-2 flex gap-3">
            {(["error", "warning", "info"] as const).map((sev) => (
              <label key={sev} className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={validationSeverityFilter.includes(sev)}
                  onChange={() => handleToggleSeverity(sev)}
                  className="accent-primary"
                />
                <span className={`text-xs font-medium ${
                  sev === "error" ? "text-red-600" : sev === "warning" ? "text-amber-600" : "text-blue-600"
                }`}>
                  {sev.charAt(0).toUpperCase() + sev.slice(1)}
                </span>
              </label>
            ))}
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="px-4 py-3 border-t border-outline-variant/50">
        <button
          type="button"
          onClick={handleRunValidation}
          disabled={validationLoading || !currentPipelineId}
          className="w-full py-2.5 px-4 bg-primary text-on-primary rounded-lg font-medium text-sm hover:opacity-90 disabled:opacity-50 transition-opacity flex items-center justify-center gap-2"
        >
          {validationLoading ? (
            <>
              <Icon name="progress_activity" size={16} className="animate-spin" />
              Validating...
            </>
          ) : (
            <>
              <Icon name="verified" size={16} />
              Run Validation
            </>
          )}
        </button>
      </div>
    </div>
  );
}
