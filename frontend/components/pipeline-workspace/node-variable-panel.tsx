"use client";

import { useCallback, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { validateVariableName } from "@/components/pipelines/variable-panel";
import type { NodeVariableBinding } from "@/lib/pipeline-workspace/types";

// ── Props ───────────────────────────────────────────────────────────────────

export interface NodeVariablePanelProps {
  nodeId: string;
}

// ── Component ───────────────────────────────────────────────────────────────

/**
 * Node-level variable binding panel.
 * Displays and manages variable bindings scoped to a single node's configuration.
 * Does NOT modify project.settings.parameters — all storage is in node.config.variableBindings.
 */
export function NodeVariablePanel({ nodeId }: NodeVariablePanelProps) {
  const node = useWorkspaceStore((s) => s.nodes.find((n) => n.id === nodeId));
  const updateNodeConfig = useWorkspaceStore((s) => s.updateNodeConfig);

  const bindings: NodeVariableBinding[] = node?.config.variableBindings ?? [];

  // ── Local form state for adding a new binding ───────────────────────────

  const [columnName, setColumnName] = useState("");
  const [variableName, setVariableName] = useState("");
  const [columnError, setColumnError] = useState<string | null>(null);
  const [variableError, setVariableError] = useState<string | null>(null);

  // ── Add Binding ─────────────────────────────────────────────────────────

  const addBinding = useCallback(
    (col: string, varName: string) => {
      const updated: NodeVariableBinding[] = [...bindings, { columnName: col, variableName: varName }];
      updateNodeConfig(nodeId, { variableBindings: updated });
    },
    [bindings, nodeId, updateNodeConfig]
  );

  // ── Remove Binding ──────────────────────────────────────────────────────

  const removeBinding = useCallback(
    (col: string) => {
      const updated = bindings.filter((b) => b.columnName !== col);
      updateNodeConfig(nodeId, { variableBindings: updated });
    },
    [bindings, nodeId, updateNodeConfig]
  );

  // ── Form Submission ─────────────────────────────────────────────────────

  const handleAdd = useCallback(() => {
    let hasError = false;

    // Validate column name
    if (!columnName.trim()) {
      setColumnError("Column name is required");
      hasError = true;
    } else {
      setColumnError(null);
    }

    // Validate variable name using existing regex validator
    const varError = validateVariableName(variableName);
    if (varError) {
      setVariableError(varError);
      hasError = true;
    } else {
      setVariableError(null);
    }

    if (hasError) return;

    addBinding(columnName.trim(), variableName.trim());
    setColumnName("");
    setVariableName("");
  }, [columnName, variableName, addBinding]);

  // ── Render ──────────────────────────────────────────────────────────────

  if (!node) {
    return (
      <div className="p-4 text-on-surface-variant font-body text-[length:var(--text-body-sm)]">
        Node not found.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Header */}
      <div>
        <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface tracking-tight">
          Variable Bindings
        </h3>
        <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mt-0.5">
          Bind columns to variables for parameterized transformations using{" "}
          <code className="font-mono bg-surface-container-high px-1 py-0.5 text-xs">
            {"{{variable_name}}"}
          </code>{" "}
          syntax.
        </p>
      </div>

      {/* Existing Bindings */}
      {bindings.length > 0 && (
        <div className="flex flex-col gap-3">
          {/* Column headers */}
          <div className="grid grid-cols-[1fr_1fr_auto] gap-3 px-1">
            <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
              Column
            </span>
            <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
              Variable
            </span>
            <span className="w-8" />
          </div>

          {bindings.map((binding) => (
            <div
              key={`${binding.columnName}-${binding.variableName}`}
              className="grid grid-cols-[1fr_1fr_auto] gap-3 items-center"
            >
              <span className="font-body text-[length:var(--text-body-md)] text-on-surface truncate">
                {binding.columnName}
              </span>
              <span className="font-mono text-[length:var(--text-body-md)] text-on-surface truncate">
                {binding.variableName}
              </span>
              <button
                type="button"
                onClick={() => removeBinding(binding.columnName)}
                className="w-8 h-8 flex items-center justify-center text-on-surface-variant hover:text-error transition-colors"
                aria-label={`Remove binding for ${binding.columnName}`}
              >
                <Icon name="close" size={18} />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Empty state */}
      {bindings.length === 0 && (
        <div className="py-8 flex flex-col items-center gap-2 border border-dashed border-outline-variant">
          <Icon
            name="data_object"
            size={32}
            className="text-on-surface-variant/50"
          />
          <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
            No variable bindings defined. Add one to get started.
          </p>
        </div>
      )}

      {/* Add Binding Form */}
      <div className="flex flex-col gap-2 pt-2 border-t border-outline-variant">
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
          New Binding
        </span>
        <div className="grid grid-cols-[1fr_1fr] gap-3">
          <div className="flex flex-col gap-1">
            <input
              type="text"
              value={columnName}
              onChange={(e) => {
                setColumnName(e.target.value);
                if (columnError) setColumnError(null);
              }}
              placeholder="column_name"
              aria-label="Column name"
              aria-invalid={!!columnError}
              className={`w-full bg-transparent border-b-2 py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none transition-colors ${
                columnError
                  ? "border-error focus:border-error"
                  : "border-outline focus:border-primary"
              }`}
            />
            {columnError && (
              <span
                role="alert"
                className="font-label text-[length:var(--text-label-sm)] text-error"
              >
                {columnError}
              </span>
            )}
          </div>
          <div className="flex flex-col gap-1">
            <input
              type="text"
              value={variableName}
              onChange={(e) => {
                setVariableName(e.target.value);
                if (variableError) setVariableError(null);
              }}
              placeholder="variable_name"
              aria-label="Variable name"
              aria-invalid={!!variableError}
              className={`w-full bg-transparent border-b-2 py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none transition-colors ${
                variableError
                  ? "border-error focus:border-error"
                  : "border-outline focus:border-primary"
              }`}
            />
            {variableError && (
              <span
                role="alert"
                className="font-label text-[length:var(--text-label-sm)] text-error"
              >
                {variableError}
              </span>
            )}
          </div>
        </div>
        <div className="pt-2">
          <button
            type="button"
            onClick={handleAdd}
            className="flex items-center gap-1.5 px-4 py-2 border-2 border-outline-variant font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-on-surface-variant hover:border-primary hover:text-primary transition-colors"
          >
            <Icon name="add" size={16} />
            Add Binding
          </button>
        </div>
      </div>
    </div>
  );
}
