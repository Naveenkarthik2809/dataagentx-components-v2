"use client";

import { useMemo, useCallback, useEffect } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { usePipelinesStore } from "@/stores/pipelines-store";
import type { Pipeline } from "@/lib/pipeline-workspace/types";

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface StateVariableEntry {
  key: string;
  value: string;
}

export interface StateTableValue {
  columns: string[];
  rows: string[][];
}

export interface RunTransformationNodeConfig {
  transformationPipelineId?: string;
  stateVariables?: StateVariableEntry[];
  stateTables?: StateTableValue[];
}

// ── Props ───────────────────────────────────────────────────────────────────

export interface RunTransformationConfigProps {
  nodeId: string;
}

// ── Filtering Logic ─────────────────────────────────────────────────────────

/**
 * Filters pipelines to return only transformation pipelines belonging to the
 * specified project. Used by the Run Transformation node config panel.
 */
export function filterTransformationPipelines(
  pipelines: Pipeline[],
  currentProjectId: string | undefined,
): Pipeline[] {
  if (!currentProjectId) return [];
  return pipelines.filter(
    (p) => p.pipelineType === "transformation" && p.pipelineProjectId === currentProjectId,
  );
}

// ── Component ───────────────────────────────────────────────────────────────

export function RunTransformationConfig({ nodeId }: RunTransformationConfigProps) {
  const updateNodeConfig = useWorkspaceStore((s) => s.updateNodeConfig);
  const node = useWorkspaceStore((s) => s.nodes.find((n) => n.id === nodeId));

  // Get the current pipeline's project ID from the pipeline builder store
  const currentProjectId = usePipelineBuilderStore((s) => {
    const currentId = s.currentPipelineId;
    const pipeline = s.pipelines.find((p) => p.id === currentId);
    return pipeline?.pipelineProjectId;
  });

  // Fetch pipelines from the pipelines store (global data)
  const allPipelines = usePipelinesStore((s) => s.data);
  const fetchByProject = usePipelinesStore((s) => s.fetchByProject);
  const projectPipelines = usePipelinesStore((s) =>
    currentProjectId ? s.projectPipelines[currentProjectId] ?? null : null,
  );
  const loading = usePipelinesStore((s) => s.loading);

  // Fetch project pipelines on mount if not already cached
  useEffect(() => {
    if (currentProjectId && !projectPipelines) {
      fetchByProject(currentProjectId);
    }
  }, [currentProjectId, projectPipelines, fetchByProject]);

  // Use project-scoped pipelines if available, otherwise filter from global data
  const transformationPipelines = useMemo(() => {
    const source = projectPipelines ?? allPipelines;
    return filterTransformationPipelines(source, currentProjectId);
  }, [projectPipelines, allPipelines, currentProjectId]);

  // Current node config typed
  const config = node?.config as RunTransformationNodeConfig | undefined;

  // Current selected transformation pipeline ID from node config
  const selectedPipelineId = config?.transformationPipelineId;

  // State variables from config
  const stateVariables = config?.stateVariables ?? [];

  // State tables from config
  const stateTables = config?.stateTables ?? [];

  // Handle pipeline selection
  const handlePipelineChange = useCallback(
    (value: string) => {
      updateNodeConfig(nodeId, { transformationPipelineId: value || undefined });
    },
    [nodeId, updateNodeConfig],
  );

  // ── State Variables handlers ──────────────────────────────────────────────

  const handleAddVariable = useCallback(() => {
    updateNodeConfig(nodeId, {
      stateVariables: [...stateVariables, { key: "", value: "" }],
    });
  }, [nodeId, stateVariables, updateNodeConfig]);

  const handleRemoveVariable = useCallback(
    (index: number) => {
      updateNodeConfig(nodeId, {
        stateVariables: stateVariables.filter((_, i) => i !== index),
      });
    },
    [nodeId, stateVariables, updateNodeConfig],
  );

  const handleUpdateVariable = useCallback(
    (index: number, field: "key" | "value", val: string) => {
      const updated = stateVariables.map((entry, i) =>
        i === index ? { ...entry, [field]: val } : entry,
      );
      updateNodeConfig(nodeId, { stateVariables: updated });
    },
    [nodeId, stateVariables, updateNodeConfig],
  );

  // ── State Tables handlers ─────────────────────────────────────────────────

  const handleAddTable = useCallback(() => {
    updateNodeConfig(nodeId, {
      stateTables: [...stateTables, { columns: [], rows: [] }],
    });
  }, [nodeId, stateTables, updateNodeConfig]);

  const handleRemoveTable = useCallback(
    (index: number) => {
      updateNodeConfig(nodeId, {
        stateTables: stateTables.filter((_, i) => i !== index),
      });
    },
    [nodeId, stateTables, updateNodeConfig],
  );

  const handleUpdateTable = useCallback(
    (index: number, value: StateTableValue) => {
      const updated = stateTables.map((t, i) => (i === index ? value : t));
      updateNodeConfig(nodeId, { stateTables: updated });
    },
    [nodeId, stateTables, updateNodeConfig],
  );

  // ── Validation ────────────────────────────────────────────────────────────

  const variableErrors = useMemo(() => {
    const errors: string[] = [];
    const names = stateVariables.map((v) => v.key);
    stateVariables.forEach((v, i) => {
      if (!v.key.trim()) {
        errors.push(`Variable ${i + 1}: name is required`);
      }
    });
    const duplicates = names.filter((n, i) => n.trim() && names.indexOf(n) !== i);
    if (duplicates.length > 0) {
      errors.push(`Duplicate variable names: ${[...new Set(duplicates)].join(", ")}`);
    }
    return errors;
  }, [stateVariables]);

  const tableErrors = useMemo(() => {
    const errors: string[] = [];
    stateTables.forEach((table, i) => {
      if (table.columns.length === 0) {
        errors.push(`Table ${i + 1}: at least one column is required`);
      }
    });
    return errors;
  }, [stateTables]);

  // ── Render ──────────────────────────────────────────────────────────────

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center gap-2">
        <Icon name="play_circle" className="text-purple-600" size={20} />
        <h3 className="text-sm font-semibold text-gray-900">Run Transformation</h3>
      </div>

      <p className="text-xs text-gray-500">
        Select a transformation pipeline from this project to execute as part of the orchestration flow.
      </p>

      {/* Pipeline Selector */}
      <div className="space-y-1.5">
        <label className="block text-xs font-medium text-gray-700">
          Transformation Pipeline
          <span className="ml-0.5 text-red-500">*</span>
        </label>

        {loading ? (
          <div className="flex items-center gap-2 py-2 text-sm text-gray-500">
            <Icon name="progress_activity" className="animate-spin" size={16} />
            Loading pipelines...
          </div>
        ) : transformationPipelines.length === 0 ? (
          /* Empty state */
          <div className="rounded border border-dashed border-gray-200 bg-gray-50 px-4 py-4 text-center">
            <Icon name="info" className="mx-auto text-gray-300" size={24} />
            <p className="mt-2 text-xs text-gray-500">
              No transformation pipelines available in this project
            </p>
            {!currentProjectId && (
              <p className="mt-1 text-xs text-gray-400">
                This pipeline is not associated with a project.
              </p>
            )}
          </div>
        ) : (
          /* Dropdown with filtered pipelines */
          <select
            value={selectedPipelineId ?? ""}
            onChange={(e) => handlePipelineChange(e.target.value)}
            className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="">Select a transformation pipeline...</option>
            {transformationPipelines.map((pipeline) => (
              <option key={pipeline.id} value={pipeline.id}>
                {pipeline.name}
              </option>
            ))}
          </select>
        )}

        <p className="text-xs text-gray-400">
          Only transformation pipelines from the current project are shown
        </p>
      </div>

      {/* Selected pipeline info */}
      {selectedPipelineId && (
        <div className="rounded border border-gray-200 bg-gray-50 p-3 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs text-gray-500">Selected Pipeline</span>
            <span className="text-xs font-medium text-gray-900">
              {transformationPipelines.find((p) => p.id === selectedPipelineId)?.name ?? "Unknown"}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-gray-500">Status</span>
            <span className="text-xs font-medium text-gray-900">
              {transformationPipelines.find((p) => p.id === selectedPipelineId)?.status ?? "—"}
            </span>
          </div>
        </div>
      )}

      {/* State Variables Section */}
      <div className="space-y-2">
        <h4 className="text-xs font-semibold text-gray-700">State Variables</h4>
        <p className="text-xs text-gray-500">
          Define state variables as key-value pairs (e.g. NAME=VALUE). Add multiple entries for each variable.
        </p>

        {stateVariables.length > 0 && (
          <div className="space-y-2">
            {stateVariables.map((variable, index) => (
              <div key={index} className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Variable name"
                  value={variable.key}
                  onChange={(e) => handleUpdateVariable(index, "key", e.target.value)}
                  className="flex-1 rounded border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <input
                  type="text"
                  placeholder="Value"
                  value={variable.value}
                  onChange={(e) => handleUpdateVariable(index, "value", e.target.value)}
                  className="flex-1 rounded border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <button
                  type="button"
                  onClick={() => handleRemoveVariable(index)}
                  className="flex items-center justify-center rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                  aria-label={`Remove variable ${variable.key || index + 1}`}
                >
                  <Icon name="close" size={16} />
                </button>
              </div>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={handleAddVariable}
          className="flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
        >
          <Icon name="add" size={14} />
          Add variable
        </button>

        {variableErrors.length > 0 && (
          <div className="space-y-1">
            {variableErrors.map((error, i) => (
              <p key={i} className="text-xs text-red-600">
                {error}
              </p>
            ))}
          </div>
        )}
      </div>

      {/* State Tables Section */}
      <div className="space-y-2">
        <h4 className="text-xs font-semibold text-gray-700">State Tables</h4>
        <p className="text-xs text-gray-500">
          Define state tables with columns and row data based on state variables
        </p>

        {stateTables.length > 0 && (
          <div className="space-y-4">
            {stateTables.map((table, tableIndex) => (
              <div
                key={tableIndex}
                className="rounded border border-gray-200 bg-gray-50 p-3 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-gray-700">
                    Table {tableIndex + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveTable(tableIndex)}
                    className="flex items-center justify-center rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                    aria-label={`Remove table ${tableIndex + 1}`}
                  >
                    <Icon name="close" size={16} />
                  </button>
                </div>

                {/* Columns */}
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-gray-600">COLUMNS</span>
                  {table.columns.length > 0 && (
                    <div className="space-y-1">
                      {table.columns.map((col, colIndex) => (
                        <div key={colIndex} className="flex items-center gap-2">
                          <input
                            type="text"
                            placeholder="Column name"
                            value={col}
                            onChange={(e) => {
                              const newColumns = [...table.columns];
                              newColumns[colIndex] = e.target.value;
                              handleUpdateTable(tableIndex, {
                                ...table,
                                columns: newColumns,
                              });
                            }}
                            className="flex-1 rounded border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const newColumns = table.columns.filter(
                                (_, i) => i !== colIndex,
                              );
                              const newRows = table.rows.map((row) =>
                                row.filter((_, i) => i !== colIndex),
                              );
                              handleUpdateTable(tableIndex, {
                                columns: newColumns,
                                rows: newRows,
                              });
                            }}
                            className="flex items-center justify-center rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                            aria-label={`Remove column ${col || colIndex + 1}`}
                          >
                            <Icon name="close" size={16} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const newColumns = [...table.columns, ""];
                      const newRows = table.rows.map((row) => [...row, ""]);
                      handleUpdateTable(tableIndex, {
                        columns: newColumns,
                        rows: newRows,
                      });
                    }}
                    className="flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
                  >
                    <Icon name="add" size={14} />
                    Add column
                  </button>
                </div>

                {/* Rows */}
                {table.columns.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-gray-600">ROWS</span>
                    {table.rows.length > 0 && (
                      <div className="space-y-1">
                        {/* Column headers */}
                        <div className="flex items-center gap-2">
                          {table.columns.map((col, colIndex) => (
                            <span
                              key={colIndex}
                              className="flex-1 text-xs font-medium text-gray-500 truncate px-1"
                            >
                              {col || `Col ${colIndex + 1}`}
                            </span>
                          ))}
                          <span className="w-7" />
                        </div>
                        {/* Row data */}
                        {table.rows.map((row, rowIndex) => (
                          <div key={rowIndex} className="flex items-center gap-2">
                            {row.map((cell, cellIndex) => (
                              <input
                                key={cellIndex}
                                type="text"
                                placeholder=""
                                value={cell}
                                onChange={(e) => {
                                  const newRows = table.rows.map((r, ri) =>
                                    ri === rowIndex
                                      ? r.map((c, ci) =>
                                          ci === cellIndex ? e.target.value : c,
                                        )
                                      : r,
                                  );
                                  handleUpdateTable(tableIndex, {
                                    ...table,
                                    rows: newRows,
                                  });
                                }}
                                className="flex-1 rounded border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                              />
                            ))}
                            <button
                              type="button"
                              onClick={() => {
                                const newRows = table.rows.filter(
                                  (_, i) => i !== rowIndex,
                                );
                                handleUpdateTable(tableIndex, {
                                  ...table,
                                  rows: newRows,
                                });
                              }}
                              className="flex items-center justify-center rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                              aria-label={`Remove row ${rowIndex + 1}`}
                            >
                              <Icon name="close" size={16} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const newRow = table.columns.map(() => "");
                        handleUpdateTable(tableIndex, {
                          ...table,
                          rows: [...table.rows, newRow],
                        });
                      }}
                      className="flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
                    >
                      <Icon name="add" size={14} />
                      Add row
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={handleAddTable}
          className="flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
        >
          <Icon name="add" size={14} />
          Add Table
        </button>

        {tableErrors.length > 0 && (
          <div className="space-y-1">
            {tableErrors.map((error, i) => (
              <p key={i} className="text-xs text-red-600">
                {error}
              </p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
