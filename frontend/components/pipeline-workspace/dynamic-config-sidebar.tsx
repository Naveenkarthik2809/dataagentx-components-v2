"use client";

import { useMemo, useEffect, useState } from "react";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import type { ConfigField, ConditionalVisibility } from "@/lib/pipeline-workspace/types";
import {
  connectorAuthConfigs,
  mapAuthFieldsToConfigFields,
  getRuntimeDatabases,
  getRuntimeSchemas,
  getRuntimeTables,
} from "@/lib/pipeline-workspace/mock/node-configs-mock";
import { SourceConfigWizard } from "@/components/pipeline-workspace/source-config-wizard";
import { CreateTableWizard } from "@/components/pipeline-workspace/create-table-wizard";
import { MappingNodeConfig } from "@/components/pipeline-workspace/mapping-node-config";
import { RunTransformationConfig } from "@/components/pipeline-workspace/run-transformation-config";
import { NodeVariablePanel } from "@/components/pipeline-workspace/node-variable-panel";
import { Icon } from "@/components/ui/icon";

// ── Dynamic Column Fields ───────────────────────────────────────────────────

/**
 * Field names that should be dynamically populated with upstream node columns.
 * These fields use `options: []` in the schema and get their options at render time.
 */
const DYNAMIC_COLUMN_FIELDS = new Set([
  "columns",
  "keyColumns",
  "nullColumns",
  "filterColumn",
  "castColumns",
  "groupByColumns",
  "aggregateColumn",
]);

/**
 * Resolves column options from the first upstream node's output schema.
 * Returns an array of { label, value } options for column selector fields.
 * Returns empty array when no upstream node is connected.
 */
function resolveUpstreamColumns(nodeId: string): Array<{ label: string; value: string }> {
  const { getUpstreamNodes } = useWorkspaceStore.getState();
  const upstreamNodes = getUpstreamNodes(nodeId);

  if (upstreamNodes.length === 0) return [];

  // Use the first upstream node's columns
  const upstream = upstreamNodes[0];
  const columns =
    upstream.config.columns ??
    upstream.config.createTableColumns ??
    [];

  // Also check selectedColumns (flattened from Record<string, string[]>)
  if (columns.length === 0 && upstream.config.selectedColumns) {
    const allCols = Object.values(upstream.config.selectedColumns).flat();
    return allCols.map((col) => ({
      label: col,
      value: col,
    }));
  }

  return (columns as Array<{ name: string }>).map((col) => ({
    label: col.name,
    value: col.name,
  }));
}

// ── Visibility Evaluation ───────────────────────────────────────────────────

function evaluateVisibility(
  condition: ConditionalVisibility,
  currentConfig: Record<string, unknown>,
): boolean {
  const controllingValue = currentConfig[condition.field];

  switch (condition.operator) {
    case "eq":
      return controllingValue === condition.value;
    case "neq":
      return controllingValue !== condition.value;
    case "in":
      return Array.isArray(condition.value)
        ? (condition.value as unknown[]).includes(controllingValue)
        : false;
    case "notIn":
      return Array.isArray(condition.value)
        ? !(condition.value as unknown[]).includes(controllingValue)
        : true;
    default:
      return true;
  }
}

// ── Field Renderers (inline, simple implementations) ────────────────────────

function TextField({
  field,
  value,
  onChange,
}: {
  field: ConfigField;
  value: string;
  onChange: (val: string) => void;
}) {
  return (
    <input
      type="text"
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value)}
      placeholder={field.description ?? field.label}
      className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
    />
  );
}

function NumberField({
  field,
  value,
  onChange,
}: {
  field: ConfigField;
  value: number | "";
  onChange: (val: number) => void;
}) {
  return (
    <input
      type="number"
      value={value ?? ""}
      onChange={(e) => onChange(Number(e.target.value))}
      placeholder={field.description ?? field.label}
      className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
    />
  );
}

function SelectField({
  field,
  value,
  onChange,
}: {
  field: ConfigField;
  value: string;
  onChange: (val: string) => void;
}) {
  return (
    <select
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value)}
      disabled={field.disabled}
      className={`w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 ${field.disabled ? "cursor-not-allowed opacity-60 bg-gray-100" : ""}`}
    >
      <option value="">Select {field.label}...</option>
      {field.options?.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}

function MultiSelectField({
  field,
  value,
  onChange,
}: {
  field: ConfigField;
  value: string[];
  onChange: (val: string[]) => void;
}) {
  const selected = Array.isArray(value) ? value : [];

  const toggleOption = (optValue: string) => {
    if (selected.includes(optValue)) {
      onChange(selected.filter((v) => v !== optValue));
    } else {
      onChange([...selected, optValue]);
    }
  };

  return (
    <div className="space-y-1">
      {field.options?.map((opt) => (
        <label
          key={opt.value}
          className="flex items-center gap-2 rounded px-2 py-1 text-sm text-gray-700 hover:bg-gray-50"
        >
          <input
            type="checkbox"
            checked={selected.includes(opt.value)}
            onChange={() => toggleOption(opt.value)}
            className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
          />
          {opt.label}
        </label>
      ))}
    </div>
  );
}

function BooleanField({
  field,
  value,
  onChange,
}: {
  field: ConfigField;
  value: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-sm text-gray-700">
      <input
        type="checkbox"
        checked={value ?? false}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
      />
      {field.description ?? "Enabled"}
    </label>
  );
}

function TextareaField({
  field,
  value,
  onChange,
}: {
  field: ConfigField;
  value: string;
  onChange: (val: string) => void;
}) {
  return (
    <textarea
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value)}
      placeholder={field.description ?? field.label}
      rows={4}
      className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 resize-y"
    />
  );
}

function ColumnDefinitionListField({
  field,
  value,
  onChange,
}: {
  field: ConfigField;
  value: Array<{ name: string; type: string }>;
  onChange: (val: Array<{ name: string; type: string }>) => void;
}) {
  const columns = Array.isArray(value) ? value : [];

  const addColumn = () => {
    onChange([...columns, { name: "", type: "VARCHAR" }]);
  };

  const updateColumn = (index: number, key: "name" | "type", val: string) => {
    const updated = columns.map((col, i) =>
      i === index ? { ...col, [key]: val } : col,
    );
    onChange(updated);
  };

  const removeColumn = (index: number) => {
    onChange(columns.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-2">
      {columns.map((col, index) => (
        <div key={index} className="flex items-center gap-2">
          <input
            type="text"
            value={col.name}
            onChange={(e) => updateColumn(index, "name", e.target.value)}
            placeholder="Column name"
            className="flex-1 rounded border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
          <input
            type="text"
            value={col.type}
            onChange={(e) => updateColumn(index, "type", e.target.value)}
            placeholder="Type"
            className="w-28 rounded border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
          <button
            type="button"
            onClick={() => removeColumn(index)}
            className="rounded p-1 text-gray-400 hover:bg-red-50 hover:text-red-500"
            aria-label="Remove column"
          >
            ✕
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={addColumn}
        className="text-sm text-blue-600 hover:text-blue-700"
      >
        + Add column
      </button>
    </div>
  );
}

function KeyValueListField({
  field,
  value,
  onChange,
}: {
  field: ConfigField;
  value: Array<{ key: string; value: string }>;
  onChange: (val: Array<{ key: string; value: string }>) => void;
}) {
  const entries = Array.isArray(value) ? value : [];

  const addEntry = () => {
    onChange([...entries, { key: "", value: "" }]);
  };

  const updateEntry = (index: number, prop: "key" | "value", val: string) => {
    const updated = entries.map((entry, i) =>
      i === index ? { ...entry, [prop]: val } : entry,
    );
    onChange(updated);
  };

  const removeEntry = (index: number) => {
    onChange(entries.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-2">
      {entries.map((entry, index) => (
        <div key={index} className="flex items-start gap-1.5 rounded border border-gray-200 bg-gray-50 p-2">
          <div className="flex-1 min-w-0 space-y-1.5">
            <input
              type="text"
              value={entry.key}
              onChange={(e) => updateEntry(index, "key", e.target.value)}
              placeholder="Variable name"
              className="w-full rounded border border-gray-300 bg-white px-2 py-1.5 text-xs text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
            <input
              type="text"
              value={entry.value}
              onChange={(e) => updateEntry(index, "value", e.target.value)}
              placeholder="Value"
              className="w-full rounded border border-gray-300 bg-white px-2 py-1.5 text-xs text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <button
            type="button"
            onClick={() => removeEntry(index)}
            className="shrink-0 mt-1 rounded p-1 text-gray-400 hover:bg-red-50 hover:text-red-500"
            aria-label="Remove entry"
          >
            ✕
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={addEntry}
        className="text-sm text-blue-600 hover:text-blue-700"
      >
        + Add variable
      </button>
    </div>
  );
}

interface StateTableValue {
  columns: string[];
  rows: string[][];
}

function StateTableField({
  field,
  value,
  onChange,
}: {
  field: ConfigField;
  value: StateTableValue;
  onChange: (val: StateTableValue) => void;
}) {
  const tableData: StateTableValue = value && typeof value === "object" && Array.isArray((value as StateTableValue).columns)
    ? value as StateTableValue
    : { columns: [], rows: [] };

  const addColumn = () => {
    const newColumns = [...tableData.columns, ""];
    const newRows = tableData.rows.map((row) => [...row, ""]);
    onChange({ columns: newColumns, rows: newRows });
  };

  const removeColumn = (colIndex: number) => {
    const newColumns = tableData.columns.filter((_, i) => i !== colIndex);
    const newRows = tableData.rows.map((row) => row.filter((_, i) => i !== colIndex));
    onChange({ columns: newColumns, rows: newRows });
  };

  const updateColumnName = (colIndex: number, name: string) => {
    const newColumns = tableData.columns.map((col, i) => (i === colIndex ? name : col));
    onChange({ ...tableData, columns: newColumns });
  };

  const addRow = () => {
    const emptyRow = tableData.columns.map(() => "");
    onChange({ ...tableData, rows: [...tableData.rows, emptyRow] });
  };

  const removeRow = (rowIndex: number) => {
    onChange({ ...tableData, rows: tableData.rows.filter((_, i) => i !== rowIndex) });
  };

  const updateCell = (rowIndex: number, colIndex: number, val: string) => {
    const newRows = tableData.rows.map((row, ri) =>
      ri === rowIndex ? row.map((cell, ci) => (ci === colIndex ? val : cell)) : row,
    );
    onChange({ ...tableData, rows: newRows });
  };

  return (
    <div className="space-y-3">
      {/* Grid columns and rows */}
      {tableData.columns.length > 0 && (
        <div className="space-y-2">
          {/* Column definitions */}
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-gray-500 uppercase tracking-wider">Columns</span>
            {tableData.columns.map((col, colIndex) => (
              <div key={colIndex} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={col}
                  onChange={(e) => updateColumnName(colIndex, e.target.value)}
                  placeholder={`Column ${colIndex + 1}`}
                  className="flex-1 min-w-0 rounded border border-gray-300 bg-white px-2 py-1.5 text-xs text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <button
                  type="button"
                  onClick={() => removeColumn(colIndex)}
                  className="shrink-0 rounded p-1 text-gray-400 hover:bg-red-50 hover:text-red-500"
                  aria-label="Remove column"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>

          {/* Row data */}
          {tableData.rows.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-gray-500 uppercase tracking-wider">Rows</span>
              {tableData.rows.map((row, rowIndex) => (
                <div key={rowIndex} className="flex items-start gap-1.5 rounded border border-gray-200 bg-gray-50 p-2">
                  <div className="flex-1 min-w-0 space-y-1">
                    {row.map((cell, colIndex) => (
                      <div key={colIndex} className="flex items-center gap-1.5">
                        <span className="shrink-0 text-[10px] text-gray-400 w-14 truncate" title={tableData.columns[colIndex] || `Col ${colIndex + 1}`}>
                          {tableData.columns[colIndex] || `Col ${colIndex + 1}`}
                        </span>
                        <input
                          type="text"
                          value={cell}
                          onChange={(e) => updateCell(rowIndex, colIndex, e.target.value)}
                          placeholder="—"
                          className="flex-1 min-w-0 rounded border border-gray-200 bg-white px-2 py-1 text-xs text-gray-900 placeholder-gray-300 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeRow(rowIndex)}
                    className="shrink-0 mt-0.5 rounded p-0.5 text-gray-400 hover:bg-red-50 hover:text-red-500"
                    aria-label="Remove row"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Empty state */}
      {tableData.columns.length === 0 && (
        <p className="text-xs text-gray-400 italic">No columns defined. Add a column to start building the grid.</p>
      )}

      {/* Action buttons */}
      <div className="flex gap-3">
        <button
          type="button"
          onClick={addColumn}
          className="text-sm text-blue-600 hover:text-blue-700"
        >
          + Add column
        </button>
        {tableData.columns.length > 0 && (
          <button
            type="button"
            onClick={addRow}
            className="text-sm text-blue-600 hover:text-blue-700"
          >
            + Add row
          </button>
        )}
      </div>
    </div>
  );
}

// ── Connection Auth Section (for source-table / destination nodes) ───────────

function ConnectionAuthSection({
  currentConfig,
  onFieldChange,
}: {
  nodeId: string;
  currentConfig: Record<string, unknown>;
  onFieldChange: (fieldName: string, value: unknown) => void;
}) {
  const connectionAuth =
    (currentConfig.connectionAuth as Record<string, unknown>) ?? {};
  const selectedConnectorId = (connectionAuth.connectorId as string) ?? "";
  const selectedAuthMethodId = (connectionAuth.authMethodId as string) ?? "";

  const selectedConnector = connectorAuthConfigs.find(
    (c) => c.connectorId === selectedConnectorId,
  );
  const selectedAuthMethod =
    selectedConnector?.authMethods.find((m) => m.id === selectedAuthMethodId) ??
    selectedConnector?.authMethods[0];

  const authFields = selectedAuthMethod
    ? mapAuthFieldsToConfigFields(selectedAuthMethod.fields, 1)
    : [];

  const handleConnectorChange = (connectorId: string) => {
    const connector = connectorAuthConfigs.find(
      (c) => c.connectorId === connectorId,
    );
    const firstMethod = connector?.authMethods[0];
    onFieldChange("connectionAuth", {
      connectorId,
      authMethodId: firstMethod?.id ?? "",
    });
  };

  const handleAuthMethodChange = (authMethodId: string) => {
    onFieldChange("connectionAuth", {
      ...connectionAuth,
      authMethodId,
    });
  };

  const handleAuthFieldChange = (fieldName: string, value: unknown) => {
    onFieldChange("connectionAuth", {
      ...connectionAuth,
      [fieldName]: value,
    });
  };

  return (
    <div className="space-y-3 border-b border-gray-200 pb-4 mb-4">
      <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-500">
        Connection
      </h4>

      {/* Connector type selector */}
      <div className="space-y-1">
        <label className="block text-xs font-medium text-gray-700">
          Connector Type<span className="ml-0.5 text-red-500">*</span>
        </label>
        <select
          value={selectedConnectorId}
          onChange={(e) => handleConnectorChange(e.target.value)}
          className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        >
          <option value="">Select connector...</option>
          {connectorAuthConfigs.map((c) => (
            <option key={c.connectorId} value={c.connectorId}>
              {c.connectorName}
            </option>
          ))}
        </select>
      </div>

      {/* Auth method selector (if connector has multiple methods) */}
      {selectedConnector && selectedConnector.authMethods.length > 1 && (
        <div className="space-y-1">
          <label className="block text-xs font-medium text-gray-700">
            Authentication Method
            <span className="ml-0.5 text-red-500">*</span>
          </label>
          <select
            value={selectedAuthMethodId || selectedConnector.authMethods[0]?.id}
            onChange={(e) => handleAuthMethodChange(e.target.value)}
            className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            {selectedConnector.authMethods.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          {selectedAuthMethod?.description && (
            <p className="text-xs text-gray-400">
              {selectedAuthMethod.description}
            </p>
          )}
        </div>
      )}

      {/* Auth fields */}
      {authFields.map((field) => {
        const fieldValue = connectionAuth[field.name];
        return (
          <div key={field.name} className="space-y-1">
            <label className="block text-xs font-medium text-gray-700">
              {field.label}
              {field.validation?.required && (
                <span className="ml-0.5 text-red-500">*</span>
              )}
            </label>
            {field.description && field.type !== "boolean" && (
              <p className="text-xs text-gray-400">{field.description}</p>
            )}
            {field.type === "select" ? (
              <select
                value={(fieldValue as string) ?? ""}
                onChange={(e) =>
                  handleAuthFieldChange(field.name, e.target.value)
                }
                className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                <option value="">Select {field.label}...</option>
                {field.options?.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            ) : field.type === "boolean" ? (
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={(fieldValue as boolean) ?? false}
                  onChange={(e) =>
                    handleAuthFieldChange(field.name, e.target.checked)
                  }
                  className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                {field.description ?? "Enabled"}
              </label>
            ) : (
              <input
                type="text"
                value={(fieldValue as string) ?? ""}
                onChange={(e) =>
                  handleAuthFieldChange(field.name, e.target.value)
                }
                placeholder={field.description ?? field.label}
                className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

// ── Main Component ──────────────────────────────────────────────────────────

export function DynamicConfigSidebar() {
  const selectedNodeIds = useWorkspaceStore((s) => s.selectedNodeIds);
  const nodes = useWorkspaceStore((s) => s.nodes);
  const connections = useWorkspaceStore((s) => s.connections);
  const getNodeConfigSchema = useWorkspaceStore((s) => s.getNodeConfigSchema);
  const updateNodeConfig = useWorkspaceStore((s) => s.updateNodeConfig);
  const runtimeEnvironment = useWorkspaceStore((s) => s.runtimeEnvironment);

  // Collapsible state for variable bindings section
  const [variableBindingsOpen, setVariableBindingsOpen] = useState(false);

  // Get the first selected node
  const selectedNodeId = useMemo(() => {
    const ids = Array.from(selectedNodeIds);
    return ids.length > 0 ? ids[0] : null;
  }, [selectedNodeIds]);

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId],
  );

  const schema = useMemo(
    () => {
      if (!selectedNode) return undefined;
      // For DDL and transaction nodes, look up schema by subtype
      if ((selectedNode.type === "ddl" || selectedNode.type === "transaction") && selectedNode.config.subtype) {
        return getNodeConfigSchema(selectedNode.config.subtype as string);
      }
      // For custom nodes with an action, look up schema by action (e.g., "run-transformation")
      if (selectedNode.type === "custom" && (selectedNode.config as Record<string, unknown>).action) {
        const actionSchema = getNodeConfigSchema((selectedNode.config as Record<string, unknown>).action as string);
        if (actionSchema) return actionSchema;
      }
      // Try direct type lookup first
      const directSchema = getNodeConfigSchema(selectedNode.type);
      if (directSchema) return directSchema;
      // For generic types (e.g. "transform", "logic"), try label-derived kebab-case lookup
      // e.g. "DataCleansing" → "data-cleansing", "MultiColumnEdit" → "multi-column-edit"
      if (selectedNode.label) {
        const kebabLabel = selectedNode.label
          .replace(/([a-z])([A-Z])/g, "$1-$2")
          .replace(/\s+/g, "-")
          .toLowerCase();
        // Some nodes use a prefixed schema key (e.g. Filter → "prepare-filter")
        const prefixedSchema = getNodeConfigSchema(`prepare-${kebabLabel}`);
        if (prefixedSchema) return prefixedSchema;
        const labelSchema = getNodeConfigSchema(kebabLabel);
        if (labelSchema) return labelSchema;
      }
      return undefined;
    },
    [selectedNode, getNodeConfigSchema],
  );

  // Sort fields by order
  const sortedFields = useMemo(
    () => (schema ? [...schema.fields].sort((a, b) => a.order - b.order) : []),
    [schema],
  );

  // Current config for the selected node (with defaults applied)
  const currentConfig = useMemo(() => {
    if (!selectedNode) return {};
    const config: Record<string, unknown> = { ...selectedNode.config };
    // Apply defaults for fields that don't have a value yet
    for (const field of sortedFields) {
      if (config[field.name] === undefined && field.defaultValue !== undefined) {
        config[field.name] = field.defaultValue;
      }
    }
    return config;
  }, [selectedNode, sortedFields]);

  // Determine if this is a DDL/Transaction node that needs runtime-aware options
  const isDdlOrTransaction = selectedNode?.type === "ddl" || selectedNode?.type === "transaction";

  // Get runtime-aware options for DDL fields
  const runtimeDatabaseOptions = useMemo(
    () => getRuntimeDatabases(runtimeEnvironment),
    [runtimeEnvironment],
  );
  const runtimeSchemaOptions = useMemo(
    () => getRuntimeSchemas(runtimeEnvironment),
    [runtimeEnvironment],
  );

  // Get runtime-aware table options based on selected database and schema
  const runtimeTableOptions = useMemo(() => {
    if (!isDdlOrTransaction || !currentConfig) return [];
    const db = currentConfig.database as string | undefined;
    const sch = currentConfig.schema as string | undefined;
    if (!db || !sch) return [];
    return getRuntimeTables(runtimeEnvironment, db, sch);
  }, [isDdlOrTransaction, currentConfig, runtimeEnvironment]);

  /**
   * Override field options dynamically for DDL/Transaction nodes.
   * - "database" field → runtime databases (disabled — determined by workspace environment)
   * - "schema" field → runtime schemas
   * - "tableName" / "tables" field → runtime tables (for alter/drop/truncate)
   */
  const getFieldWithRuntimeOptions = (field: ConfigField): ConfigField => {
    if (!isDdlOrTransaction) return field;

    if (field.name === "database" && field.type === "select") {
      return { ...field, options: runtimeDatabaseOptions, disabled: true };
    }
    if (field.name === "schema" && field.type === "select") {
      return { ...field, options: runtimeSchemaOptions };
    }
    // For Alter Table, Drop Table, Truncate Table — show existing tables as select
    const subtype = currentConfig.subtype as string | undefined;
    if (
      field.name === "tableName" &&
      subtype &&
      ["alter-table", "drop-table", "truncate-table"].includes(subtype) &&
      runtimeTableOptions.length > 0
    ) {
      return { ...field, type: "select", options: runtimeTableOptions };
    }
    return field;
  };

  // ── Dynamic upstream column options for transform-pipeline fields ────────────
  const upstreamColumnOptions = useMemo(() => {
    if (!selectedNodeId) return [];
    return resolveUpstreamColumns(selectedNodeId);
  }, [selectedNodeId, nodes, connections]);

  const getFieldWithDynamicColumnOptions = (field: ConfigField): ConfigField => {
    if (
      DYNAMIC_COLUMN_FIELDS.has(field.name) &&
      Array.isArray(field.options) &&
      field.options.length === 0
    ) {
      return { ...field, options: upstreamColumnOptions };
    }
    return field;
  };

  // ── Dynamic options for Run Transformation node ─────────────────────────────
  const isRunTransformationNode =
    selectedNode?.type === "custom" &&
    (selectedNode?.config as Record<string, unknown>)?.action === "run-transformation";

  const tabs = usePipelineBuilderStore((s) => s.tabs);
  const transformationPipelines = useMemo(
    () => tabs.filter((t) => t.pipelineType === "transformation"),
    [tabs],
  );

  const getFieldWithTransformationOptions = (field: ConfigField): ConfigField => {
    if (!isRunTransformationNode) return field;

    if (field.name === "transformationPipelineId" && field.type === "select") {
      if (transformationPipelines.length === 0) {
        return {
          ...field,
          options: [{ label: "No transformation pipelines available", value: "" }],
          disabled: true,
        };
      }
      return {
        ...field,
        options: transformationPipelines.map((tab) => ({
          label: tab.label,
          value: tab.id,
        })),
        disabled: false,
      };
    }
    return field;
  };

  // Auto-populate database field from runtime environment for DDL/Transaction nodes
  const autoPopulatedDatabase = useMemo(() => {
    if (!isDdlOrTransaction || runtimeDatabaseOptions.length === 0) return null;
    return runtimeDatabaseOptions[0]?.value ?? null;
  }, [isDdlOrTransaction, runtimeDatabaseOptions]);

  // If database field is not set but we have a default from the runtime, auto-set it
  useEffect(() => {
    if (
      isDdlOrTransaction &&
      selectedNodeId &&
      autoPopulatedDatabase &&
      !currentConfig.database
    ) {
      updateNodeConfig(selectedNodeId, { database: autoPopulatedDatabase });
    }
  }, [isDdlOrTransaction, selectedNodeId, autoPopulatedDatabase, currentConfig.database, updateNodeConfig]);

  // No node selected — don't render
  if (!selectedNodeId || !selectedNode) {
    return null;
  }

  // ── Special-case nodes that have dedicated UIs (must be checked BEFORE the
  //    schema guard so they work even when no config-schema row exists in the DB)

  // Mapping nodes ─────────────────────────────────────────────────────────────
  if (
    (selectedNode.type === "transform" && selectedNode.config.transformType === "mapping") ||
    selectedNode.type === "mapping"
  ) {
    return (
      <div className="flex h-full flex-col bg-surface-container-lowest">
        <div className="flex items-center justify-between px-4 py-3 border-b border-outline-variant shrink-0">
          <div className="flex items-center gap-2">
            <Icon name="swap_horiz" size={18} className="text-primary" />
            <div>
              <h3 className="font-headline text-[length:var(--text-title-sm)] text-on-surface">Mapping</h3>
              <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                Column mapping
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => useWorkspaceStore.getState().deselectAll()}
            className="p-1 text-on-surface-variant hover:text-on-surface transition-colors"
            aria-label="Close"
          >
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-hidden">
          <MappingNodeConfig nodeId={selectedNodeId} config={selectedNode.config} />
        </div>
      </div>
    );
  }

  // No schema found — fallback message
  if (!schema) {
    return (
      <div className="flex h-full flex-col border-l border-outline-variant bg-surface-container-lowest">
        <div className="flex items-center justify-between border-b border-outline-variant px-4 py-3">
          <div>
            <h3 className="font-headline text-[length:var(--text-title-sm)] text-on-surface">
              {selectedNode.label}
            </h3>
            <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">{selectedNode.type}</p>
          </div>
          <button
            type="button"
            onClick={() => useWorkspaceStore.getState().deselectAll()}
            className="p-1 text-on-surface-variant hover:text-on-surface transition-colors"
            aria-label="Close"
          >
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="flex flex-1 items-center justify-center p-4">
          <p className="text-center text-sm text-on-surface-variant">
            No configuration available for this node type.
          </p>
        </div>
      </div>
    );
  }

  // Handle field value change
  const handleFieldChange = (fieldName: string, value: unknown) => {
    updateNodeConfig(selectedNodeId, { [fieldName]: value });
  };

  // Check if a field should be visible based on visibleWhen condition
  const isFieldVisible = (field: ConfigField): boolean => {
    if (!field.visibleWhen) return true;
    return evaluateVisibility(field.visibleWhen, currentConfig);
  };

  // Render a single field based on its type
  const renderField = (field: ConfigField) => {
    const value = currentConfig[field.name];

    switch (field.type) {
      case "text":
        return (
          <TextField
            field={field}
            value={value as string}
            onChange={(val) => handleFieldChange(field.name, val)}
          />
        );
      case "number":
        return (
          <NumberField
            field={field}
            value={value as number | ""}
            onChange={(val) => handleFieldChange(field.name, val)}
          />
        );
      case "select":
        return (
          <SelectField
            field={field}
            value={value as string}
            onChange={(val) => handleFieldChange(field.name, val)}
          />
        );
      case "multi-select":
        return (
          <MultiSelectField
            field={field}
            value={value as string[]}
            onChange={(val) => handleFieldChange(field.name, val)}
          />
        );
      case "boolean":
        return (
          <BooleanField
            field={field}
            value={value as boolean}
            onChange={(val) => handleFieldChange(field.name, val)}
          />
        );
      case "textarea":
        return (
          <TextareaField
            field={field}
            value={value as string}
            onChange={(val) => handleFieldChange(field.name, val)}
          />
        );
      case "column-definition-list":
        return (
          <ColumnDefinitionListField
            field={field}
            value={value as Array<{ name: string; type: string }>}
            onChange={(val) => handleFieldChange(field.name, val)}
          />
        );
      case "key-value-list":
        return (
          <KeyValueListField
            field={field}
            value={value as Array<{ key: string; value: string }>}
            onChange={(val) => handleFieldChange(field.name, val)}
          />
        );
      case "state-table":
        return (
          <StateTableField
            field={field}
            value={value as StateTableValue}
            onChange={(val) => handleFieldChange(field.name, val)}
          />
        );
      default:
        return (
          <p className="text-xs text-gray-400">
            Unsupported field type: {field.type}
          </p>
        );
    }
  };

  // ── Source-table nodes use the wizard ───────────────────────────────────────
  if (selectedNode.type === "source-table") {
    // If wizard is completed, show a compact summary with an Edit button
    if (currentConfig.wizardCompleted) {
      const connectorName =
        (currentConfig.connector as string) ?? "Unknown Connector";
      const selectedTables = Array.isArray(currentConfig.selectedTables)
        ? (currentConfig.selectedTables as string[])
        : [];

      return (
        <div className="flex h-full flex-col border-l border-gray-200 bg-white">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">
                {schema.label}
              </h3>
              <p className="text-xs text-gray-500">{selectedNode.type}</p>
            </div>
            <button
              type="button"
              onClick={() => useWorkspaceStore.getState().deselectAll()}
              className="p-1 text-gray-400 hover:text-gray-600 transition-colors"
              aria-label="Close"
            >
              <Icon name="close" size={18} />
            </button>
          </div>

          {/* Summary view */}
          <div className="flex-1 overflow-y-auto px-4 py-3">
            <div className="space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                Source Configuration
              </h4>
              <div className="rounded border border-gray-200 bg-gray-50 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-gray-500">Connector</span>
                  <span className="text-xs font-medium text-gray-900">
                    {connectorName}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-gray-500">Tables Selected</span>
                  <span className="text-xs font-medium text-gray-900">
                    {selectedTables.length}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleFieldChange("wizardCompleted", false)}
                className="w-full rounded border border-blue-300 bg-blue-50 px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-100 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
              >
                Edit Configuration
              </button>
            </div>
          </div>

          {/* Save button at the bottom */}
          <div className="border-t border-gray-200 px-4 py-3">
            <button
              type="button"
              onClick={() => useWorkspaceStore.getState().deselectAll()}
              className="w-full rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
            >
              Save
            </button>
          </div>
        </div>
      );
    }

    // Show the wizard for source-table nodes that haven't completed config
    return (
      <SourceConfigWizard
        nodeId={selectedNodeId}
        connectorId={(selectedNode.config.connector as string) ?? ""}
        currentConfig={currentConfig}
        onFieldChange={handleFieldChange}
      />
    );
  }

  // ── All other node types use the standard schema-driven form ────────────────

  // ── Create-table nodes use the wizard ───────────────────────────────────────
  if (selectedNode.type === "ddl" && selectedNode.config.subtype === "create-table") {
    return (
      <CreateTableWizard
        nodeId={selectedNodeId}
        currentConfig={currentConfig}
        onFieldChange={handleFieldChange}
      />
    );
  }

  // ── Mapping nodes use the dedicated mapping config panel ────────────────────

  // ── Run Transformation nodes use the dedicated config panel ──────────────────
  if (
    selectedNode.type === "custom" &&
    (selectedNode.config as Record<string, unknown>)?.action === "run-transformation"
  ) {
    return (
      <div className="flex h-full flex-col border-l border-gray-200 bg-white">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Run Transformation</h3>
            <p className="text-xs text-gray-500">Execute a transformation pipeline</p>
          </div>
          <button
            type="button"
            onClick={() => useWorkspaceStore.getState().deselectAll()}
            className="p-1 text-gray-400 hover:text-gray-600 transition-colors"
            aria-label="Close"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        {/* Run Transformation config panel */}
        <div className="flex-1 overflow-y-auto px-4 py-3">
          <RunTransformationConfig nodeId={selectedNodeId} />
        </div>

        {/* Save button */}
        <div className="border-t border-gray-200 px-4 py-3">
          <button
            type="button"
            onClick={() => useWorkspaceStore.getState().deselectAll()}
            className="w-full rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
          >
            Save
          </button>
        </div>
      </div>
    );
  }

  // ── Standard schema-driven form ────────────────────────────────────────────

  return (
    <div className="flex h-full flex-col border-l border-gray-200 bg-white">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
        <div>
          <h3 className="text-sm font-semibold text-gray-900">{schema.label}</h3>
          <p className="text-xs text-gray-500">{selectedNode.type}</p>
        </div>
        <button
          type="button"
          onClick={() => useWorkspaceStore.getState().deselectAll()}
          className="p-1 text-gray-400 hover:text-gray-600 transition-colors"
          aria-label="Close"
        >
          <Icon name="close" size={18} />
        </button>
      </div>

      {/* Scrollable form area */}
      <div className="flex-1 overflow-y-auto px-4 py-3">
        <div className="space-y-4">
          {/* Connection auth section for destination nodes */}
          {selectedNode.type === "destination" && (
            <ConnectionAuthSection
              nodeId={selectedNodeId}
              currentConfig={currentConfig}
              onFieldChange={handleFieldChange}
            />
          )}

          {sortedFields.map((rawField) => {
            let field = getFieldWithRuntimeOptions(rawField);
            field = getFieldWithTransformationOptions(field);
            field = getFieldWithDynamicColumnOptions(field);
            if (!isFieldVisible(field)) return null;

            return (
              <div key={field.name} className="space-y-1">
                <label className="block text-xs font-medium text-gray-700">
                  {field.label}
                  {field.validation?.required && (
                    <span className="ml-0.5 text-red-500">*</span>
                  )}
                </label>
                {field.description && field.type !== "boolean" && (
                  <p className="text-xs text-gray-400">{field.description}</p>
                )}
                {field.disabled && field.name === "database" && (
                  <p className="text-xs text-amber-600">
                    Database is determined by the workspace environment
                  </p>
                )}
                {renderField(field)}
              </div>
            );
          })}
        </div>

        {/* Variable Bindings — collapsible section */}
        <div className="mt-6 border-t border-gray-200 pt-4">
          <button
            type="button"
            onClick={() => setVariableBindingsOpen((prev) => !prev)}
            className="flex w-full items-center justify-between text-left"
            aria-expanded={variableBindingsOpen}
            aria-controls="variable-bindings-section"
          >
            <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">
              Variable Bindings
            </span>
            <Icon
              name={variableBindingsOpen ? "expand_less" : "expand_more"}
              size={18}
              className="text-gray-400"
            />
          </button>
          {variableBindingsOpen && (
            <div id="variable-bindings-section" className="mt-3">
              <NodeVariablePanel nodeId={selectedNodeId} />
            </div>
          )}
        </div>
      </div>

      {/* Save button at the bottom */}
      <div className="border-t border-gray-200 px-4 py-3">
        <button
          type="button"
          onClick={() => useWorkspaceStore.getState().deselectAll()}
          className="w-full rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
        >
          Save
        </button>
      </div>
    </div>
  );
}
