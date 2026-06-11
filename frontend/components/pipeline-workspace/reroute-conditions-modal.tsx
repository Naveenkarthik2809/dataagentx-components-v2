"use client";

import React, { useState, useCallback, useEffect, useMemo } from "react";
import { Icon } from "@/components/ui/icon";
import { WorkspaceModal, ModalCancelButton, ModalPrimaryButton } from "./workspace-modal";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import type {
  RerouteNodeConfig,
  RerouteBranch,
  ConditionExpression,
} from "@/lib/pipeline-workspace/types";

// ── Types ────────────────────────────────────────────────────────────────────

export interface RerouteConditionsModalProps {
  open: boolean;
  nodeId: string;
  config: RerouteNodeConfig;
  upstreamColumns: string[];
  onSave: (config: RerouteNodeConfig) => void;
  onCancel: () => void;
}

/** A condition rule or group (recursive, like business rules) */
export interface RerouteRule {
  id: string;
  type: "rule" | "group";
  /** For type === "rule" */
  column?: string;
  operator?: string;
  value?: string;
  /** For type === "group" */
  combinator?: "and" | "or";
  children?: RerouteRule[];
}

/** A routing block: target node + condition group */
interface RoutingBlock {
  id: string;
  target_node_id: string;
  label: string;
  is_else: boolean;
  combinator: "and" | "or";
  rules: RerouteRule[];
}

interface DownstreamNode {
  nodeId: string;
  label: string;
  type: string;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function genId(): string {
  return `r-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function newRule(): RerouteRule {
  return { id: genId(), type: "rule", column: "", operator: "eq", value: "" };
}

function newGroup(): RerouteRule {
  return { id: genId(), type: "group", combinator: "and", children: [newRule()] };
}

/** Convert RerouteRule[] to ConditionExpression[] for storage */
function rulesToConditions(rules: RerouteRule[]): ConditionExpression[] {
  return rules.map((rule) => {
    if (rule.type === "group") {
      return {
        id: rule.id,
        type: "group",
        combinator: rule.combinator ?? "and",
        children: rulesToConditions(rule.children ?? []),
        left_operand: { type: "column", value: "" },
        operator: "eq" as const,
        right_operand: null,
      } as unknown as ConditionExpression;
    }
    return {
      id: rule.id,
      left_operand: { type: "column", value: rule.column ?? "" },
      operator: (rule.operator ?? "eq") as ConditionExpression["operator"],
      right_operand: { type: "value", value: rule.value ?? "" },
    };
  });
}

/** Convert ConditionExpression[] back to RerouteRule[] for editing */
function conditionsToRules(conditions: ConditionExpression[]): RerouteRule[] {
  return conditions.map((cond) => {
    const c = cond as unknown as Record<string, unknown>;
    if (c.type === "group") {
      return {
        id: (c.id as string) ?? genId(),
        type: "group" as const,
        combinator: (c.combinator as "and" | "or") ?? "and",
        children: conditionsToRules((c.children as ConditionExpression[]) ?? []),
      };
    }
    return {
      id: cond.id ?? genId(),
      type: "rule" as const,
      column: cond.left_operand?.value ?? "",
      operator: cond.operator ?? "eq",
      value: cond.right_operand?.value ?? "",
    };
  });
}

/** Convert branches config to RoutingBlocks for editing */
function branchesToBlocks(branches: RerouteBranch[]): RoutingBlock[] {
  return branches.map((b) => ({
    id: b.id,
    target_node_id: b.target_node_id ?? "",
    label: b.label,
    is_else: b.is_else ?? false,
    combinator: b.combinator ?? "and",
    rules: b.conditions.length > 0 ? conditionsToRules(b.conditions) : [newRule()],
  }));
}

/** Convert RoutingBlocks back to RerouteBranch[] for storage */
function blocksToBranches(blocks: RoutingBlock[]): RerouteBranch[] {
  return blocks.map((block) => ({
    id: block.id,
    label: block.label,
    conditions: block.is_else ? [] : rulesToConditions(block.rules),
    combinator: block.combinator,
    target_node_id: block.target_node_id,
    is_else: block.is_else,
  }));
}

// ── Operators ────────────────────────────────────────────────────────────────

const OPERATORS = [
  { label: "Equals", value: "eq" },
  { label: "Not Equals", value: "neq" },
  { label: "Greater Than", value: "gt" },
  { label: "Less Than", value: "lt" },
  { label: "Greater or Equal", value: "gte" },
  { label: "Less or Equal", value: "lte" },
  { label: "Contains", value: "contains" },
  { label: "In", value: "in" },
  { label: "Is Null", value: "is_null" },
  { label: "Is Not Null", value: "is_not_null" },
];

// ── Main Component ───────────────────────────────────────────────────────────

export function RerouteConditionsModal({
  open,
  nodeId,
  config: initialConfig,
  upstreamColumns,
  onSave,
  onCancel,
}: RerouteConditionsModalProps) {
  const [blocks, setBlocks] = useState<RoutingBlock[]>([]);

  // Get downstream connections
  const connections = useWorkspaceStore((s) => s.connections);
  const nodes = useWorkspaceStore((s) => s.nodes);

  const downstreamNodes: DownstreamNode[] = useMemo(() => {
    return connections
      .filter((c) => c.sourceNodeId === nodeId)
      .map((c) => {
        const targetNode = nodes.find((n) => n.id === c.targetNodeId);
        return {
          nodeId: c.targetNodeId,
          label: targetNode?.label
            ? `${targetNode.label} (${c.targetNodeId.slice(-8)})`
            : c.targetNodeId.slice(0, 12),
          type: targetNode?.type || "unknown",
        };
      })
      // Deduplicate by nodeId (in case of multiple connections to same target)
      .filter((item, idx, arr) => arr.findIndex((x) => x.nodeId === item.nodeId) === idx);
  }, [connections, nodes, nodeId]);

  // Sync state on open
  useEffect(() => {
    if (open) {
      const existing = branchesToBlocks(initialConfig.branches ?? []);
      setBlocks(existing.length > 0 ? existing : []);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // ── Block CRUD ─────────────────────────────────────────────────────────────

  const addBlock = useCallback(() => {
    setBlocks((prev) => [
      ...prev,
      {
        id: genId(),
        target_node_id: "",
        label: `Condition ${prev.length + 1}`,
        is_else: false,
        combinator: "and",
        rules: [newRule()],
      },
    ]);
  }, []);

  const addElseBlock = useCallback(() => {
    // Only one else allowed
    setBlocks((prev) => {
      if (prev.some((b) => b.is_else)) return prev;
      return [
        ...prev,
        {
          id: genId(),
          target_node_id: "",
          label: "Else",
          is_else: true,
          combinator: "and",
          rules: [],
        },
      ];
    });
  }, []);

  const removeBlock = useCallback((blockId: string) => {
    setBlocks((prev) => prev.filter((b) => b.id !== blockId));
  }, []);

  const updateBlockTarget = useCallback((blockId: string, targetNodeId: string) => {
    setBlocks((prev) =>
      prev.map((b) => {
        if (b.id !== blockId) return b;
        const targetNode = nodes.find((n) => n.id === targetNodeId);
        return {
          ...b,
          target_node_id: targetNodeId,
          label: targetNode?.label || b.label,
        };
      }),
    );
  }, [nodes]);

  const updateBlockCombinator = useCallback((blockId: string, combinator: "and" | "or") => {
    setBlocks((prev) =>
      prev.map((b) => (b.id === blockId ? { ...b, combinator } : b)),
    );
  }, []);

  const updateBlockRules = useCallback((blockId: string, rules: RerouteRule[]) => {
    setBlocks((prev) =>
      prev.map((b) => (b.id === blockId ? { ...b, rules } : b)),
    );
  }, []);

  // ── Save ───────────────────────────────────────────────────────────────────

  const handleSave = useCallback(() => {
    onSave({
      ...initialConfig,
      branches: blocksToBranches(blocks),
    });
  }, [initialConfig, blocks, onSave]);

  const hasElse = blocks.some((b) => b.is_else);

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <WorkspaceModal
      open={open}
      onClose={onCancel}
      title="Reroute Conditions"
      icon="alt_route"
      iconColor="text-primary"
      maxWidth="max-w-5xl"
      footer={
        <>
          <ModalCancelButton onClick={onCancel} />
          <ModalPrimaryButton onClick={handleSave}>Save</ModalPrimaryButton>
        </>
      }
    >
      <div className="flex flex-col min-h-[450px] max-h-[600px] overflow-y-auto p-5 gap-4">
        {blocks.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-on-surface-variant/50">
            <Icon name="alt_route" size={40} className="mb-3 opacity-40" />
            <p className="text-sm font-medium">No routing conditions defined</p>
            <p className="text-xs mt-1 text-center max-w-sm">
              Add conditions to route data to different downstream nodes based on column values.
            </p>
            <div className="flex items-center gap-3 mt-5">
              <button
                type="button"
                onClick={addBlock}
                className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-on-primary bg-primary rounded-md hover:opacity-90 transition-colors"
              >
                <Icon name="add" size={16} />
                Add Condition
              </button>
              <button
                type="button"
                onClick={addElseBlock}
                className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-on-surface-variant border border-outline-variant/50 rounded-md hover:bg-surface-container-low transition-colors"
              >
                <Icon name="alt_route" size={16} />
                Add Else (fallback)
              </button>
            </div>
          </div>
        ) : (
          <>
            {blocks.map((block, idx) => (
              <RoutingBlockEditor
                key={block.id}
                block={block}
                index={idx}
                downstreamNodes={downstreamNodes}
                upstreamColumns={upstreamColumns}
                assignedTargets={blocks.filter((b) => b.id !== block.id).map((b) => b.target_node_id).filter(Boolean)}
                onRemove={() => removeBlock(block.id)}
                onTargetChange={(target) => updateBlockTarget(block.id, target)}
                onCombinatorChange={(c) => updateBlockCombinator(block.id, c)}
                onRulesChange={(rules) => updateBlockRules(block.id, rules)}
              />
            ))}

            {/* Add buttons at the bottom */}
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={addBlock}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-primary border border-primary/30 rounded hover:bg-primary/5 transition-colors"
              >
                <Icon name="add" size={14} />
                Add Condition
              </button>
              {!hasElse && (
                <button
                  type="button"
                  onClick={addElseBlock}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-on-surface-variant border border-outline-variant/50 rounded hover:bg-surface-container-low transition-colors"
                >
                  <Icon name="alt_route" size={14} />
                  Add Else (fallback)
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </WorkspaceModal>
  );
}

// ── Routing Block Editor ─────────────────────────────────────────────────────

function RoutingBlockEditor({
  block,
  index,
  downstreamNodes,
  upstreamColumns,
  assignedTargets,
  onRemove,
  onTargetChange,
  onCombinatorChange,
  onRulesChange,
}: {
  block: RoutingBlock;
  index: number;
  downstreamNodes: DownstreamNode[];
  upstreamColumns: string[];
  assignedTargets: string[];
  onRemove: () => void;
  onTargetChange: (target: string) => void;
  onCombinatorChange: (c: "and" | "or") => void;
  onRulesChange: (rules: RerouteRule[]) => void;
}) {
  // Available targets = downstream nodes not already assigned to other blocks
  const availableTargets = downstreamNodes.filter(
    (n) => n.nodeId === block.target_node_id || !assignedTargets.includes(n.nodeId),
  );

  if (block.is_else) {
    return (
      <div className="border border-amber-200 bg-amber-50/30 rounded-lg p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded bg-amber-100 flex items-center justify-center">
              <Icon name="alt_route" size={14} className="text-amber-700" />
            </div>
            <span className="text-sm font-medium text-amber-800">Else (fallback)</span>
            <span className="text-[10px] text-amber-600 bg-amber-100 px-1.5 py-0.5 rounded">
              receives unmatched records
            </span>
          </div>
          <button
            type="button"
            onClick={onRemove}
            className="p-1 text-amber-400 hover:text-error transition-colors"
            aria-label="Remove else block"
          >
            <Icon name="close" size={16} />
          </button>
        </div>

        {/* Target selector */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-amber-700 font-medium shrink-0">Route to:</span>
          <div className="relative flex-1 max-w-xs">
            <select
              value={block.target_node_id}
              onChange={(e) => onTargetChange(e.target.value)}
              className="w-full appearance-none border border-amber-200 bg-white px-2.5 py-1.5 pr-7 text-sm text-on-surface focus:border-primary focus:outline-none rounded"
            >
              <option value="">Select downstream node...</option>
              {availableTargets.map((n) => (
                <option key={n.nodeId} value={n.nodeId}>{n.label}</option>
              ))}
            </select>
            <Icon name="expand_more" size={14} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="border border-primary/20 bg-primary/[0.02] rounded-lg p-4">
      {/* Header: target selector + remove */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded bg-primary/10 flex items-center justify-center">
              <span className="text-xs font-bold text-primary">{index + 1}</span>
            </div>
            <span className="text-xs text-on-surface-variant font-medium shrink-0">Route to:</span>
          </div>
          <div className="relative min-w-[200px]">
            <select
              value={block.target_node_id}
              onChange={(e) => onTargetChange(e.target.value)}
              className="w-full appearance-none border border-outline-variant/50 bg-surface-container-lowest px-2.5 py-1.5 pr-7 text-sm text-on-surface focus:border-primary focus:outline-none rounded"
            >
              <option value="">Select downstream node...</option>
              {availableTargets.map((n) => (
                <option key={n.nodeId} value={n.nodeId}>{n.label}</option>
              ))}
            </select>
            <Icon name="expand_more" size={14} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant" />
          </div>
        </div>
        <button
          type="button"
          onClick={onRemove}
          className="p-1 text-on-surface-variant/30 hover:text-error transition-colors"
          aria-label="Remove condition block"
        >
          <Icon name="close" size={16} />
        </button>
      </div>

      {/* Condition group (recursive, like business rules) */}
      <ConditionGroupEditor
        rules={block.rules}
        combinator={block.combinator}
        columns={upstreamColumns}
        depth={0}
        onRulesChange={onRulesChange}
        onCombinatorChange={onCombinatorChange}
      />
    </div>
  );
}

// ── Condition Group Editor (recursive AND/OR like Business Rules) ─────────────

function ConditionGroupEditor({
  rules,
  combinator,
  columns,
  depth,
  onRulesChange,
  onCombinatorChange,
}: {
  rules: RerouteRule[];
  combinator: "and" | "or";
  columns: string[];
  depth: number;
  onRulesChange: (rules: RerouteRule[]) => void;
  onCombinatorChange: (c: "and" | "or") => void;
}) {
  const [collapsed, setCollapsed] = useState(false);

  const addRule = () => onRulesChange([...rules, newRule()]);
  const addGroup = () => onRulesChange([...rules, newGroup()]);

  const updateItem = (id: string, patch: Partial<RerouteRule>) =>
    onRulesChange(rules.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const removeItem = (id: string) => {
    const filtered = rules.filter((r) => r.id !== id);
    onRulesChange(filtered.length > 0 ? filtered : [newRule()]);
  };

  const updateGroupChildren = (id: string, children: RerouteRule[]) =>
    onRulesChange(rules.map((r) => (r.id === id ? { ...r, children } : r)));

  const updateGroupCombinator = (id: string, c: "and" | "or") =>
    onRulesChange(rules.map((r) => (r.id === id ? { ...r, combinator: c } : r)));

  const borderColor = depth === 0 ? "border-primary/20" : depth === 1 ? "border-blue-300/40" : "border-purple-300/40";
  const bgColor = depth === 0 ? "bg-transparent" : depth === 1 ? "bg-blue-50/30" : "bg-purple-50/20";

  return (
    <div className={`${depth > 0 ? `border ${borderColor} ${bgColor} rounded-lg p-3` : ""} space-y-2`}>
      {/* Combinator toggle */}
      <div className="flex items-center gap-2 mb-2">
        {depth > 0 && (
          <button
            type="button"
            onClick={() => setCollapsed((p) => !p)}
            className="shrink-0 w-5 h-5 flex items-center justify-center text-on-surface-variant hover:text-primary transition-colors rounded"
            aria-label={collapsed ? "Expand group" : "Collapse group"}
          >
            <Icon name={collapsed ? "chevron_right" : "expand_more"} size={16} />
          </button>
        )}
        <CombinatorToggle value={combinator} onChange={onCombinatorChange} />
        <span className="text-xs text-on-surface-variant">
          {combinator === "and" ? "All conditions must match" : "Any condition must match"}
        </span>
      </div>

      {!collapsed && (
        <>
          {rules.map((rule, idx) => (
            <div key={rule.id}>
              {idx > 0 && (
                <div className="flex items-center gap-2 py-1">
                  <div className="flex-1 border-t border-outline-variant/20" />
                  <span className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant/50">
                    {combinator}
                  </span>
                  <div className="flex-1 border-t border-outline-variant/20" />
                </div>
              )}

              {rule.type === "rule" ? (
                <ConditionRuleRow
                  rule={rule}
                  columns={columns}
                  onUpdate={(patch) => updateItem(rule.id, patch)}
                  onRemove={() => removeItem(rule.id)}
                />
              ) : (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => removeItem(rule.id)}
                    className="absolute -top-1 -right-1 z-10 w-5 h-5 flex items-center justify-center rounded-full bg-error/10 text-error hover:bg-error/20 transition-colors"
                    aria-label="Remove group"
                  >
                    <Icon name="close" size={12} />
                  </button>
                  <ConditionGroupEditor
                    rules={rule.children ?? [newRule()]}
                    combinator={rule.combinator ?? "and"}
                    columns={columns}
                    depth={depth + 1}
                    onRulesChange={(children) => updateGroupChildren(rule.id, children)}
                    onCombinatorChange={(c) => updateGroupCombinator(rule.id, c)}
                  />
                </div>
              )}
            </div>
          ))}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={addRule}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-primary hover:bg-primary/10 rounded transition-colors"
            >
              <Icon name="add" size={14} />
              Add Rule
            </button>
            <button
              type="button"
              onClick={addGroup}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-on-surface-variant hover:bg-surface-container-high rounded transition-colors"
            >
              <Icon name="add_circle_outline" size={14} />
              Add Group
            </button>
          </div>
        </>
      )}
    </div>
  );
}

// ── Combinator Toggle ────────────────────────────────────────────────────────

function CombinatorToggle({
  value,
  onChange,
}: {
  value: "and" | "or";
  onChange: (v: "and" | "or") => void;
}) {
  return (
    <div className="flex items-center gap-0.5 border border-outline-variant/40 rounded overflow-hidden">
      <button
        type="button"
        onClick={() => onChange("and")}
        className={`px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider transition-colors ${
          value === "and"
            ? "bg-primary text-on-primary"
            : "bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-low"
        }`}
      >
        AND
      </button>
      <button
        type="button"
        onClick={() => onChange("or")}
        className={`px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider transition-colors ${
          value === "or"
            ? "bg-primary text-on-primary"
            : "bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-low"
        }`}
      >
        OR
      </button>
    </div>
  );
}

// ── Condition Rule Row ───────────────────────────────────────────────────────

function ConditionRuleRow({
  rule,
  columns,
  onUpdate,
  onRemove,
}: {
  rule: RerouteRule;
  columns: string[];
  onUpdate: (patch: Partial<RerouteRule>) => void;
  onRemove: () => void;
}) {
  const noValueOps = ["is_null", "is_not_null"];
  const showValue = !noValueOps.includes(rule.operator ?? "");

  return (
    <div className="flex items-center gap-2 rounded border border-outline-variant/20 bg-surface-container-lowest/60 px-2.5 py-2 hover:border-outline-variant/40 transition-colors">
      {/* Column */}
      <div className="relative flex-1 min-w-[140px]">
        <select
          value={rule.column ?? ""}
          onChange={(e) => onUpdate({ column: e.target.value })}
          className="w-full appearance-none border border-outline-variant/50 bg-surface-container-lowest px-2 py-1.5 pr-7 text-sm text-on-surface focus:border-primary focus:outline-none rounded"
        >
          <option value="">Select column...</option>
          {columns.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <Icon name="expand_more" size={14} className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-on-surface-variant" />
      </div>

      {/* Operator */}
      <div className="relative min-w-[130px]">
        <select
          value={rule.operator ?? "eq"}
          onChange={(e) => onUpdate({ operator: e.target.value })}
          className="w-full appearance-none border border-outline-variant/50 bg-surface-container-lowest px-2 py-1.5 pr-7 text-sm text-on-surface focus:border-primary focus:outline-none rounded"
        >
          {OPERATORS.map((op) => (
            <option key={op.value} value={op.value}>{op.label}</option>
          ))}
        </select>
        <Icon name="expand_more" size={14} className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-on-surface-variant" />
      </div>

      {/* Value */}
      {showValue && (
        <div className="flex-1 min-w-[120px]">
          <input
            type="text"
            value={rule.value ?? ""}
            onChange={(e) => onUpdate({ value: e.target.value })}
            placeholder="Enter value..."
            className="w-full border border-outline-variant/50 bg-surface-container-lowest px-2 py-1.5 text-sm text-on-surface placeholder:text-on-surface-variant/40 focus:border-primary focus:outline-none rounded"
          />
        </div>
      )}

      {/* Remove */}
      <button
        type="button"
        onClick={onRemove}
        className="shrink-0 p-1 text-on-surface-variant/30 hover:text-error transition-colors"
        aria-label="Remove rule"
      >
        <Icon name="close" size={16} />
      </button>
    </div>
  );
}
