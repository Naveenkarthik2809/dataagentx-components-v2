"use client";

import React, { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { WorkspaceModal } from "@/components/pipeline-workspace/workspace-modal";
import { usePipelineValidationStore } from "@/stores/pipeline-validation-store";

/**
 * Validation Results Modal — pipeline as top-level, components nested inside.
 */

interface RuleResult {
  rule_id: string;
  passed: boolean;
  status: "passed" | "failed" | "warning" | "not_applicable";
  severity: string;
  message: string | null;
  details: Record<string, unknown>;
}

interface NodeResult {
  node_id: string;
  node_name: string;
  node_type: string;
  valid: boolean;
  error_count: number;
  warning_count: number;
  info_count: number;
  rules: RuleResult[];
}

const RULE_LABELS: Record<string, string> = {
  config_complete: "Config Completeness",
  sql_syntax: "SQL Syntax",
  sql_dangerous_operations: "Dangerous Operations",
  graph_no_cycles: "Graph Cycles",
  graph_connected: "Graph Connectivity",
  graph_has_output: "Has Output",
  connection_exists: "Connection Validity",
  node_label: "Node Labels",
};

export function ValidationResultsModal() {
  const {
    validationModalOpen,
    closeValidationModal,
    validationResults,
  } = usePipelineValidationStore();

  if (!validationResults) return null;

  const data = validationResults as unknown as {
    valid: boolean;
    error_count: number;
    warning_count: number;
    info_count: number;
    nodes_validated: number;
    nodes?: NodeResult[];
    pipeline_rules?: RuleResult[];
    results: unknown[];
  };

  const nodes = data.nodes ?? [];
  const pipelineRules = data.pipeline_rules ?? [];

  return (
    <WorkspaceModal
      open={validationModalOpen}
      onClose={closeValidationModal}
      title="Validation Results"
      icon={data.valid ? "check_circle" : "error"}
      iconColor={data.valid ? "text-green-600" : "text-red-600"}
      maxWidth="max-w-3xl"
    >
      <div className="flex-1 overflow-y-auto">
        {/* Summary bar */}
        <div className="px-4 py-3 bg-surface-container-low border-b border-outline-variant/30 flex items-center gap-4">
          <span className={`text-sm font-medium ${data.valid ? "text-green-600" : "text-red-600"}`}>
            {data.valid ? "✓ Valid" : "✗ Invalid"}
          </span>
          <span className="text-xs text-on-surface-variant">
            {data.nodes_validated} nodes validated
          </span>
          {data.error_count > 0 && (
            <span className="text-xs text-red-600 font-medium">
              {data.error_count} error{data.error_count > 1 ? "s" : ""}
            </span>
          )}
          {data.warning_count > 0 && (
            <span className="text-xs text-amber-600 font-medium">
              {data.warning_count} warning{data.warning_count > 1 ? "s" : ""}
            </span>
          )}
        </div>

        {/* Pipeline container — top level */}
        <div className="px-4 py-3">
          <div className="border border-outline-variant/30 rounded-xl overflow-hidden">
            {/* Pipeline header */}
            <div className="px-4 py-3 bg-surface-container-low flex items-center gap-2">
              <Icon name="account_tree" size={18} className="text-primary" />
              <span className="text-sm font-semibold text-on-surface">Pipeline</span>
              <span className={`ml-auto text-xs font-medium ${data.valid ? "text-green-600" : "text-red-600"}`}>
                {data.valid ? "All checks passed" : "Issues found"}
              </span>
            </div>

            {/* Pipeline-level rules */}
            {pipelineRules.length > 0 && (
              <div className="px-4 py-2 border-b border-outline-variant/20">
                {pipelineRules.map((rule) => (
                  <RuleRow key={rule.rule_id} rule={rule} />
                ))}
              </div>
            )}

            {/* Components (nested inside pipeline) */}
            <div className="divide-y divide-outline-variant/20">
              {nodes.map((node) => (
                <ComponentSection key={node.node_id} node={node} />
              ))}
            </div>

            {/* Empty state */}
            {nodes.length === 0 && pipelineRules.length === 0 && (
              <div className="px-4 py-8 text-center text-on-surface-variant">
                <Icon name="check_circle" size={36} className="text-green-500 mx-auto mb-2" />
                <p className="text-sm">No issues found. Pipeline is ready to run.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </WorkspaceModal>
  );
}

function ComponentSection({ node }: { node: NodeResult }) {
  const [expanded, setExpanded] = useState(true);
  const applicableRules = node.rules.filter((r) => r.status !== "not_applicable");
  const naRules = node.rules.filter((r) => r.status === "not_applicable");

  return (
    <div className="bg-surface">
      {/* Component header — indented to show it's inside pipeline */}
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className="w-full px-4 pl-8 py-2.5 flex items-center gap-2 hover:bg-surface-container-low/50 transition-colors"
      >
        <Icon
          name={node.valid ? "check_circle" : "error"}
          size={15}
          className={node.valid ? "text-green-600" : "text-red-600"}
        />
        <span className="text-[13px] font-medium text-on-surface flex-1 text-left">
          {node.node_name}
        </span>
        <span className="text-[11px] text-on-surface-variant/60 font-mono">{node.node_type}</span>
        {node.error_count > 0 && (
          <span className="text-[10px] text-red-600 bg-red-50 px-1.5 py-0.5 rounded-full font-medium">
            {node.error_count}
          </span>
        )}
        {node.warning_count > 0 && (
          <span className="text-[10px] text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded-full font-medium">
            {node.warning_count}
          </span>
        )}
        <Icon name={expanded ? "expand_less" : "expand_more"} size={14} className="text-on-surface-variant/50" />
      </button>

      {/* Rules list — further indented */}
      {expanded && (
        <div className="pl-12 pr-4 pb-2 space-y-0.5">
          {/* Applicable rules first */}
          {applicableRules.map((rule, idx) => (
            <RuleRow key={`${rule.rule_id}-${idx}`} rule={rule} />
          ))}
          {/* N/A rules dimmed at the end */}
          {naRules.map((rule, idx) => (
            <RuleRow key={`na-${rule.rule_id}-${idx}`} rule={rule} />
          ))}
        </div>
      )}
    </div>
  );
}

function RuleRow({ rule }: { rule: RuleResult }) {
  const label = RULE_LABELS[rule.rule_id] || rule.rule_id;

  if (rule.status === "not_applicable") {
    return (
      <div className="flex items-center gap-2 py-1 opacity-35">
        <Icon name="remove" size={13} className="text-on-surface-variant" />
        <span className="text-[12px] text-on-surface-variant">{label}</span>
        <span className="text-[11px] text-on-surface-variant ml-auto">N/A</span>
      </div>
    );
  }

  if (rule.status === "passed") {
    return (
      <div className="flex items-center gap-2 py-1">
        <Icon name="check_circle" size={13} className="text-green-600" />
        <span className="text-[12px] text-on-surface">{label}</span>
        <span className="text-[11px] text-green-600 font-medium ml-auto">Passed</span>
      </div>
    );
  }

  // Failed
  return (
    <div className="flex items-start gap-2 py-1">
      <Icon
        name={rule.severity === "error" ? "error" : "warning"}
        size={13}
        className={`mt-0.5 ${rule.severity === "error" ? "text-red-600" : "text-amber-600"}`}
      />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-[12px] text-on-surface font-medium">{label}</span>
          <span className={`text-[11px] font-medium ml-auto ${rule.severity === "error" ? "text-red-600" : "text-amber-600"}`}>
            Failed
          </span>
        </div>
        {rule.message && (
          <p className="text-[11px] text-on-surface-variant mt-0.5 leading-tight">{rule.message}</p>
        )}
      </div>
    </div>
  );
}
