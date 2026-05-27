"use client";

import React from "react";
import { Icon } from "@/components/ui/icon";
import { WorkspaceModal } from "@/components/pipeline-workspace/workspace-modal";
import { usePipelineValidationStore, type ValidationResultItem } from "@/stores/pipeline-validation-store";

/**
 * Validation Results Modal — shows all validation errors/warnings grouped by severity.
 */
export function ValidationResultsModal() {
  const {
    validationModalOpen,
    closeValidationModal,
    validationResults,
    validationSeverityFilter,
  } = usePipelineValidationStore();

  if (!validationResults) return null;

  const filteredResults = validationResults.results.filter((r) =>
    validationSeverityFilter.includes(r.severity as "error" | "warning" | "info")
  );

  const errors = filteredResults.filter((r) => r.severity === "error");
  const warnings = filteredResults.filter((r) => r.severity === "warning");
  const infos = filteredResults.filter((r) => r.severity === "info");

  return (
    <WorkspaceModal
      open={validationModalOpen}
      onClose={closeValidationModal}
      title="Validation Results"
      icon={validationResults.valid ? "check_circle" : "error"}
      iconColor={validationResults.valid ? "text-green-600" : "text-red-600"}
      maxWidth="max-w-2xl"
    >
      <div className="flex-1 overflow-y-auto">
        {/* Summary bar */}
        <div className="px-4 py-3 bg-surface-container-low border-b border-outline-variant/30 flex items-center gap-4">
          <span className={`text-sm font-medium ${validationResults.valid ? "text-green-600" : "text-red-600"}`}>
            {validationResults.valid ? "✓ Valid" : "✗ Invalid"}
          </span>
          <span className="text-xs text-on-surface-variant">
            {validationResults.nodes_validated} nodes validated
          </span>
          {validationResults.error_count > 0 && (
            <span className="text-xs text-red-600 font-medium">
              {validationResults.error_count} error{validationResults.error_count > 1 ? "s" : ""}
            </span>
          )}
          {validationResults.warning_count > 0 && (
            <span className="text-xs text-amber-600 font-medium">
              {validationResults.warning_count} warning{validationResults.warning_count > 1 ? "s" : ""}
            </span>
          )}
        </div>

        <div className="px-4 py-3 space-y-4">
          {/* Errors */}
          {errors.length > 0 && (
            <ResultGroup title="Errors" severity="error" items={errors} />
          )}

          {/* Warnings */}
          {warnings.length > 0 && (
            <ResultGroup title="Warnings" severity="warning" items={warnings} />
          )}

          {/* Info */}
          {infos.length > 0 && (
            <ResultGroup title="Info" severity="info" items={infos} />
          )}

          {/* No issues */}
          {filteredResults.length === 0 && (
            <div className="text-center py-8 text-on-surface-variant">
              <Icon name="check_circle" size={40} className="text-green-500 mx-auto mb-2" />
              <p className="text-sm">No issues found. Pipeline is ready to run.</p>
            </div>
          )}
        </div>
      </div>
    </WorkspaceModal>
  );
}

function ResultGroup({ title, severity, items }: { title: string; severity: string; items: ValidationResultItem[] }) {
  const iconMap = { error: "error", warning: "warning", info: "info" };
  const colorMap = { error: "text-red-600", warning: "text-amber-600", info: "text-blue-600" };
  const bgMap = { error: "bg-red-50", warning: "bg-amber-50", info: "bg-blue-50" };

  return (
    <div>
      <h4 className={`text-xs font-medium uppercase tracking-wide mb-2 ${colorMap[severity as keyof typeof colorMap]}`}>
        {title} ({items.length})
      </h4>
      <div className="space-y-2">
        {items.map((item, idx) => (
          <div
            key={`${item.rule_id}-${item.node_id}-${idx}`}
            className={`p-3 rounded-lg border border-outline-variant/30 ${bgMap[severity as keyof typeof bgMap]}`}
          >
            <div className="flex items-start gap-2">
              <Icon
                name={iconMap[severity as keyof typeof iconMap]}
                size={16}
                className={`mt-0.5 ${colorMap[severity as keyof typeof colorMap]}`}
              />
              <div className="flex-1 min-w-0">
                <p className="text-sm text-on-surface">{item.message}</p>
                <div className="flex items-center gap-3 mt-1">
                  {item.node_name && (
                    <span className="text-xs text-on-surface-variant">
                      Node: <strong>{item.node_name}</strong>
                    </span>
                  )}
                  <span className="text-xs text-on-surface-variant opacity-60">
                    Rule: {item.rule_id}
                  </span>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
