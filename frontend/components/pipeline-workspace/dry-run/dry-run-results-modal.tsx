"use client";

import React, { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { WorkspaceModal } from "@/components/pipeline-workspace/workspace-modal";
import { usePipelineValidationStore, type DryRunNodeResult } from "@/stores/pipeline-validation-store";

/**
 * Dry Run Results Modal — shows per-node SQL + data preview.
 */
export function DryRunResultsModal() {
  const { dryRunModalOpen, closeDryRunModal, dryRunResults } = usePipelineValidationStore();

  if (!dryRunResults) return null;

  return (
    <WorkspaceModal
      open={dryRunModalOpen}
      onClose={closeDryRunModal}
      title="Dry Run Results"
      icon={dryRunResults.valid ? "science" : "error"}
      iconColor={dryRunResults.valid ? "text-teal-600" : "text-red-600"}
      maxWidth="max-w-4xl"
    >
      <div className="flex-1 overflow-y-auto">
        {/* Summary bar */}
        <div className="px-4 py-3 bg-surface-container-low border-b border-outline-variant/30 flex items-center gap-4">
          <span className={`text-sm font-medium ${dryRunResults.valid ? "text-green-600" : "text-red-600"}`}>
            {dryRunResults.valid ? "✓ Passed" : "✗ Failed"}
          </span>
          <span className="text-xs text-on-surface-variant">
            Mode: {dryRunResults.mode}
          </span>
          <span className="text-xs text-on-surface-variant">
            Duration: {(dryRunResults.duration_ms / 1000).toFixed(1)}s
          </span>
          <span className="text-xs text-on-surface-variant">
            {(dryRunResults.nodes?.length ?? 0)} node{(dryRunResults.nodes?.length ?? 0) !== 1 ? "s" : ""}
          </span>
        </div>

        {/* Node results */}
        <div className="px-4 py-3 space-y-3">
          {(dryRunResults.nodes ?? []).map((node) => (
            <NodeResultCard key={node.node_id} node={node} />
          ))}

          {(!dryRunResults.nodes || dryRunResults.nodes.length === 0) && (
            <div className="text-center py-8 text-on-surface-variant">
              <Icon name="info" size={40} className="text-on-surface-variant/50 mx-auto mb-2" />
              <p className="text-sm">No node results available.</p>
            </div>
          )}
        </div>
      </div>
    </WorkspaceModal>
  );
}

function NodeResultCard({ node }: { node: DryRunNodeResult }) {
  const [expanded, setExpanded] = useState(true);
  const [showSql, setShowSql] = useState(false);

  const statusIcon = node.status === "success" ? "check_circle" : node.status === "failed" ? "error" : "skip_next";
  const statusColor = node.status === "success" ? "text-green-600" : node.status === "failed" ? "text-red-600" : "text-on-surface-variant";

  return (
    <div className="border border-outline-variant/40 rounded-xl overflow-hidden">
      {/* Node header */}
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between px-4 py-2.5 bg-surface-container-low hover:bg-surface-container-high transition-colors"
      >
        <div className="flex items-center gap-2">
          <Icon name={statusIcon} size={16} className={statusColor} />
          <span className="text-sm font-medium text-on-surface">{node.node_name}</span>
          <span className="text-xs text-on-surface-variant bg-surface-container px-1.5 py-0.5 rounded">
            {node.node_type}
          </span>
        </div>
        <div className="flex items-center gap-3">
          {node.row_count > 0 && (
            <span className="text-xs text-on-surface-variant">{node.row_count} rows</span>
          )}
          {node.duration_ms > 0 && (
            <span className="text-xs text-on-surface-variant">{node.duration_ms}ms</span>
          )}
          <Icon name={expanded ? "expand_less" : "expand_more"} size={18} />
        </div>
      </button>

      {/* Expanded content */}
      {expanded && (
        <div className="px-4 py-3 space-y-3">
          {/* Error message */}
          {node.error && (
            <div className="p-2 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-xs text-red-700">{node.error}</p>
            </div>
          )}

          {/* SQL toggle */}
          {node.generated_sql && (
            <div>
              <button
                type="button"
                onClick={() => setShowSql(!showSql)}
                className="text-xs text-primary hover:underline flex items-center gap-1"
              >
                <Icon name="code" size={14} />
                {showSql ? "Hide SQL" : "Show SQL"}
              </button>
              {showSql && (
                <pre className="mt-2 p-3 bg-surface-container-low rounded-lg text-xs text-on-surface overflow-x-auto max-h-[200px] overflow-y-auto border border-outline-variant/30">
                  {node.generated_sql}
                </pre>
              )}
            </div>
          )}

          {/* Data preview table */}
          {node.preview && node.preview.columns.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-surface-container-low">
                    {node.preview.columns.map((col) => (
                      <th
                        key={col}
                        className="px-3 py-1.5 text-left font-medium text-on-surface-variant border-b border-outline-variant/30"
                      >
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {node.preview.rows.map((row, rowIdx) => (
                    <tr key={rowIdx} className="hover:bg-surface-container-low/50">
                      {(row as unknown[]).map((cell, cellIdx) => (
                        <td
                          key={cellIdx}
                          className="px-3 py-1.5 text-on-surface border-b border-outline-variant/20 max-w-[200px] truncate"
                        >
                          {cell === null ? (
                            <span className="text-on-surface-variant italic">null</span>
                          ) : (
                            String(cell)
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
