"use client";

import React, { useState, useCallback, useEffect } from "react";
import { Icon } from "@/components/ui/icon";
import { WorkspaceModal, ModalCancelButton, ModalPrimaryButton } from "./workspace-modal";
import { ExpressionBuilderRow } from "./expression-builder-row";
import type {
  RerouteBranch,
  ConditionExpression,
} from "@/lib/pipeline-workspace/types";

// ── Types ────────────────────────────────────────────────────────────────────

export interface RerouteBranchModalProps {
  open: boolean;
  branch: RerouteBranch;
  upstreamColumns: string[];
  onSave: (updated: RerouteBranch) => void;
  onCancel: () => void;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function generateConditionId(): string {
  return `cond-${crypto.randomUUID().slice(0, 8)}`;
}

function createDefaultCondition(): ConditionExpression {
  return {
    id: generateConditionId(),
    left_operand: { type: "column", value: "" },
    operator: "eq",
    right_operand: { type: "value", value: "" },
  };
}

// ── Component ────────────────────────────────────────────────────────────────

export function RerouteBranchModal({
  open,
  branch,
  upstreamColumns,
  onSave,
  onCancel,
}: RerouteBranchModalProps) {
  const [conditions, setConditions] = useState<ConditionExpression[]>(branch.conditions);
  const [combinator, setCombinator] = useState<"and" | "or">(branch.combinator);

  // Sync local state when branch prop changes
  useEffect(() => {
    if (open) {
      setConditions(branch.conditions);
      setCombinator(branch.combinator);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const addCondition = useCallback(() => {
    setConditions((prev) => [...prev, createDefaultCondition()]);
  }, []);

  const removeCondition = useCallback((conditionId: string) => {
    setConditions((prev) => prev.filter((c) => c.id !== conditionId));
  }, []);

  const updateCondition = useCallback((updated: ConditionExpression) => {
    setConditions((prev) =>
      prev.map((c) => (c.id === updated.id ? updated : c)),
    );
  }, []);

  const handleSave = useCallback(() => {
    onSave({ ...branch, conditions, combinator });
  }, [branch, conditions, combinator, onSave]);

  return (
    <WorkspaceModal
      open={open}
      onClose={onCancel}
      title={branch.label}
      icon="alt_route"
      iconColor="text-primary"
      maxWidth="max-w-4xl"
      footer={
        <>
          <ModalCancelButton onClick={onCancel} />
          <ModalPrimaryButton onClick={handleSave}>Save</ModalPrimaryButton>
        </>
      }
    >
      {/* AND/OR Toggle bar */}
      <div className="flex items-center gap-3 px-5 py-3 border-b border-outline-variant/50 bg-surface-container-low">
        <button
          type="button"
          onClick={() => setCombinator("and")}
          className={`px-3 py-1 rounded text-xs font-semibold uppercase tracking-wider transition-colors ${
            combinator === "and"
              ? "bg-primary text-on-primary"
              : "bg-surface-container-lowest text-on-surface-variant border border-outline-variant/50 hover:border-primary/40"
          }`}
        >
          AND
        </button>
        <button
          type="button"
          onClick={() => setCombinator("or")}
          className={`px-3 py-1 rounded text-xs font-semibold uppercase tracking-wider transition-colors ${
            combinator === "or"
              ? "bg-primary text-on-primary"
              : "bg-surface-container-lowest text-on-surface-variant border border-outline-variant/50 hover:border-primary/40"
          }`}
        >
          OR
        </button>
        <span className="text-sm text-on-surface-variant">
          {combinator === "and" ? "All conditions must match" : "Any condition must match"}
        </span>
      </div>

      {/* Conditions list */}
      <div className="flex-1 overflow-y-auto px-5 py-4 min-h-[300px]">
        {conditions.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-on-surface-variant/50">
            <Icon name="filter_list" size={36} className="mb-3 opacity-40" />
            <p className="text-sm">No conditions yet</p>
            <p className="text-xs mt-1">Add a condition to define when records should route to this branch</p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {conditions.map((condition, idx) => (
              <React.Fragment key={condition.id}>
                {idx > 0 && (
                  <div className="flex items-center gap-2 pl-2">
                    <span className="text-[11px] uppercase tracking-wider text-on-surface-variant/50 font-semibold">
                      {combinator.toUpperCase()}
                    </span>
                    <div className="flex-1 h-px bg-outline-variant/20" />
                  </div>
                )}
                <ExpressionBuilderRow
                  expression={condition}
                  upstreamColumns={upstreamColumns}
                  onChange={(updated) => updateCondition(updated)}
                  onRemove={() => removeCondition(condition.id)}
                />
              </React.Fragment>
            ))}
          </div>
        )}
      </div>

      {/* Add Condition button at bottom of content area */}
      <div className="px-5 py-3 border-t border-outline-variant/30">
        <button
          type="button"
          onClick={addCondition}
          className="flex items-center gap-1.5 text-primary hover:text-primary/80 transition-colors text-sm font-medium"
        >
          <Icon name="add" size={16} />
          Add Condition
        </button>
      </div>
    </WorkspaceModal>
  );
}
