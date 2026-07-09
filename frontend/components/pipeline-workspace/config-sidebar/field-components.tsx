"use client";

import React, { useMemo, useState } from "react";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import type { ConfigField } from "@/lib/pipeline-workspace/types";
import { FilterConditionsModal, type FilterConditionRow } from "@/components/pipeline-workspace/filter-conditions-modal";
import { CodeEditorModal } from "@/components/pipeline-workspace/code-editor-modal";
import { RulesTableModal, type RulesTableRow, type RulesTableColumnDef } from "@/components/pipeline-workspace/rules-table-modal";
import { BusinessRulesModal, type BusinessRulesConfig, defaultBusinessRulesConfig } from "@/components/pipeline-workspace/business-rules-modal";
import type { EditorLanguage } from "@/components/ui/code-editor";
import { Icon } from "@/components/ui/icon";
import { resolveUpstreamColumns, countRules } from "./helpers";

export function TextField({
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
      className="w-full rounded-lg border border-outline/30 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface placeholder-on-surface-variant/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
    />
  );
}

export function NumberField({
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
      className="w-full rounded-lg border border-outline/30 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface placeholder-on-surface-variant/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
    />
  );
}

export function SelectField({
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
      className={`w-full rounded-lg border border-outline/30 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary ${field.disabled ? "cursor-not-allowed opacity-60 bg-surface-container-low" : ""}`}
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

export function MultiSelectField({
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
          className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-on-surface-variant hover:bg-surface-container-low"
        >
          <input
            type="checkbox"
            checked={selected.includes(opt.value)}
            onChange={() => toggleOption(opt.value)}
            className="h-4 w-4 rounded border-outline/40 text-primary focus:ring-primary"
          />
          {opt.label}
        </label>
      ))}
    </div>
  );
}

export function BooleanField({
  field,
  value,
  onChange,
}: {
  field: ConfigField;
  value: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-sm text-on-surface-variant">
      <input
        type="checkbox"
        checked={value ?? false}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 rounded border-outline/30 text-primary focus:ring-primary"
      />
      {field.description ?? "Enabled"}
    </label>
  );
}

export function TextareaField({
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
      className="w-full rounded border border-outline/30 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface placeholder-on-surface-variant/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary resize-y"
    />
  );
}

export function ColumnDefinitionListField({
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
            className="flex-1 rounded border border-outline/30 bg-surface-container-lowest px-2 py-1.5 text-sm text-on-surface placeholder-on-surface-variant/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          />
          <input
            type="text"
            value={col.type}
            onChange={(e) => updateColumn(index, "type", e.target.value)}
            placeholder="Type"
            className="w-28 rounded border border-outline/30 bg-surface-container-lowest px-2 py-1.5 text-sm text-on-surface placeholder-on-surface-variant/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          />
          <button
            type="button"
            onClick={() => removeColumn(index)}
            className="rounded p-1 text-on-surface-variant/60 hover:bg-red-50 hover:text-error"
            aria-label="Remove column"
          >
            ✕
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={addColumn}
        className="text-sm text-primary hover:text-blue-700"
      >
        + Add column
      </button>
    </div>
  );
}

export function KeyValueListField({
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
        <div key={index} className="flex items-start gap-1.5 rounded border border-outline/20 bg-surface-container-low p-2">
          <div className="flex-1 min-w-0 space-y-1.5">
            <input
              type="text"
              value={entry.key}
              onChange={(e) => updateEntry(index, "key", e.target.value)}
              placeholder="Variable name"
              className="w-full rounded border border-outline/30 bg-surface-container-lowest px-2 py-1.5 text-xs text-on-surface placeholder-on-surface-variant/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <input
              type="text"
              value={entry.value}
              onChange={(e) => updateEntry(index, "value", e.target.value)}
              placeholder="Value"
              className="w-full rounded border border-outline/30 bg-surface-container-lowest px-2 py-1.5 text-xs text-on-surface placeholder-on-surface-variant/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
          <button
            type="button"
            onClick={() => removeEntry(index)}
            className="shrink-0 mt-1 rounded p-1 text-on-surface-variant/60 hover:bg-red-50 hover:text-error"
            aria-label="Remove entry"
          >
            ✕
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={addEntry}
        className="text-sm text-primary hover:text-blue-700"
      >
        + Add variable
      </button>
    </div>
  );
}

export interface StateTableValue {
  columns: string[];
  rows: string[][];
}

export function StateTableField({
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
            <span className="text-xs font-medium text-on-surface-variant uppercase tracking-wider">Columns</span>
            {tableData.columns.map((col, colIndex) => (
              <div key={colIndex} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={col}
                  onChange={(e) => updateColumnName(colIndex, e.target.value)}
                  placeholder={`Column ${colIndex + 1}`}
                  className="flex-1 min-w-0 rounded border border-outline/30 bg-surface-container-lowest px-2 py-1.5 text-xs text-on-surface placeholder-on-surface-variant/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
                <button
                  type="button"
                  onClick={() => removeColumn(colIndex)}
                  className="shrink-0 rounded p-1 text-on-surface-variant/60 hover:bg-red-50 hover:text-error"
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
              <span className="text-xs font-medium text-on-surface-variant uppercase tracking-wider">Rows</span>
              {tableData.rows.map((row, rowIndex) => (
                <div key={rowIndex} className="flex items-start gap-1.5 rounded border border-outline/20 bg-surface-container-low p-2">
                  <div className="flex-1 min-w-0 space-y-1">
                    {row.map((cell, colIndex) => (
                      <div key={colIndex} className="flex items-center gap-1.5">
                        <span className="shrink-0 text-[10px] text-on-surface-variant/60 w-14 truncate" title={tableData.columns[colIndex] || `Col ${colIndex + 1}`}>
                          {tableData.columns[colIndex] || `Col ${colIndex + 1}`}
                        </span>
                        <input
                          type="text"
                          value={cell}
                          onChange={(e) => updateCell(rowIndex, colIndex, e.target.value)}
                          placeholder="—"
                          className="flex-1 min-w-0 rounded border border-outline/20 bg-surface-container-lowest px-2 py-1 text-xs text-on-surface placeholder-on-surface-variant/40 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                        />
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeRow(rowIndex)}
                    className="shrink-0 mt-0.5 rounded p-0.5 text-on-surface-variant/60 hover:bg-red-50 hover:text-error"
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
        <p className="text-xs text-on-surface-variant/60 italic">No columns defined. Add a column to start building the grid.</p>
      )}

      {/* Action buttons */}
      <div className="flex gap-3">
        <button
          type="button"
          onClick={addColumn}
          className="text-sm text-primary hover:text-blue-700"
        >
          + Add column
        </button>
        {tableData.columns.length > 0 && (
          <button
            type="button"
            onClick={addRow}
            className="text-sm text-primary hover:text-blue-700"
          >
            + Add row
          </button>
        )}
      </div>
    </div>
  );
}

export function FilterConditionsField({
  nodeId,
  field,
  value,
  onChange,
}: {
  nodeId: string;
  field: ConfigField;
  value: FilterConditionRow[] | undefined;
  onChange: (val: FilterConditionRow[]) => void;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const nodes = useWorkspaceStore((s) => s.nodes);
  const connections = useWorkspaceStore((s) => s.connections);

  // Resolve upstream columns for the column dropdown
  const columns: Array<{ name: string; type?: string }> = useMemo(() => {
    const cols = resolveUpstreamColumns(nodeId);
    return cols.map((c) => ({ name: c.value, type: c.type || undefined }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodeId, nodes, connections]);

  const rows = Array.isArray(value) ? value : [];
  const summary = rows.length > 0
    ? rows.map((r) => `${r.column} ${r.qualifier === "Not" ? "NOT " : ""}${r.comparator} ${r.value}`).join(", ")
    : "";

  return (
    <>
      <div className="relative">
        <input
          type="text"
          value={summary}
          readOnly
          placeholder="Click ⚙ to configure filter conditions"
          className="w-full border border-outline/30 bg-surface-container-lowest px-3 py-2 pr-8 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none cursor-pointer"
          onClick={() => setModalOpen(true)}
        />
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant/60 hover:text-primary transition-colors"
          aria-label="Open filter conditions"
        >
          <Icon name="settings" size={14} />
        </button>
      </div>
      <FilterConditionsModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        rows={rows}
        columns={columns}
        onSave={onChange}
      />
    </>
  );
}

export function CodeEditorField({
  field,
  value,
  onChange,
}: {
  field: ConfigField;
  value: { code: string; language: EditorLanguage } | undefined;
  onChange: (val: { code: string; language: EditorLanguage }) => void;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const code = value?.code ?? "";
  const language = value?.language ?? "sql";

  const summary = code
    ? `${code.substring(0, 60)}${code.length > 60 ? "…" : ""}`
    : "";

  return (
    <>
      <div className="relative">
        <input
          type="text"
          value={summary}
          readOnly
          placeholder="Click to open code editor"
          className="w-full border border-outline/30 bg-surface-container-lowest px-3 py-2 pr-8 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none cursor-pointer font-mono"
          onClick={() => setModalOpen(true)}
        />
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant/60 hover:text-primary transition-colors"
          aria-label="Open code editor"
        >
          <Icon name="code" size={14} />
        </button>
      </div>
      <CodeEditorModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={field.label ?? "Custom Filter"}
        value={code}
        language={language as EditorLanguage}
        onSave={(newCode, newLang) => onChange({ code: newCode, language: newLang })}
      />
    </>
  );
}

export function RulesTableField({
  nodeId,
  field,
  value,
  onChange,
}: {
  nodeId: string;
  field: ConfigField;
  value: RulesTableRow[] | undefined;
  onChange: (val: RulesTableRow[]) => void;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const nodes = useWorkspaceStore((s) => s.nodes);
  const connections = useWorkspaceStore((s) => s.connections);

  // Resolve upstream columns for column-type dropdowns
  const upstreamColumns: Array<{ name: string; type?: string }> = useMemo(() => {
    const cols = resolveUpstreamColumns(nodeId);
    return cols.map((c) => ({ name: c.value, type: c.type || undefined }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodeId, nodes, connections]);

  const rows = Array.isArray(value) ? value : [];
  const columnDefs: RulesTableColumnDef[] = (field.tableColumns ?? []).map((tc) => ({
    key: tc.key,
    label: tc.label,
    type: tc.type,
    options: tc.options,
    placeholder: tc.placeholder,
    useUpstreamColumns: tc.useUpstreamColumns,
    visibleWhen: tc.visibleWhen,
  }));

  const summary = rows.length > 0
    ? `${rows.length} rule${rows.length !== 1 ? "s" : ""} configured`
    : "";

  return (
    <>
      <div className="relative">
        <input
          type="text"
          value={summary}
          readOnly
          placeholder="Click ⚙ to configure rules"
          className="w-full border border-outline/30 bg-surface-container-lowest px-3 py-2 pr-8 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none cursor-pointer"
          onClick={() => setModalOpen(true)}
        />
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant/60 hover:text-primary transition-colors"
          aria-label="Open rules table"
        >
          <Icon name="settings" size={14} />
        </button>
      </div>
      <RulesTableModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={field.label}
        columnDefs={columnDefs}
        rows={rows}
        upstreamColumns={upstreamColumns}
        onSave={onChange}
      />
    </>
  );
}

export function BusinessRulesField({
  nodeId,
  field,
  value,
  onChange,
}: {
  nodeId: string;
  field: ConfigField;
  value: BusinessRulesConfig | undefined;
  onChange: (val: BusinessRulesConfig) => void;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const nodes = useWorkspaceStore((s) => s.nodes);
  const connections = useWorkspaceStore((s) => s.connections);

  const upstreamColumns: Array<{ name: string; type?: string }> = useMemo(() => {
    const cols = resolveUpstreamColumns(nodeId);
    return cols.map((c) => ({ name: c.value, type: c.type || undefined }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodeId, nodes, connections]);

  const config: BusinessRulesConfig = useMemo(() => {
    if (!value) return defaultBusinessRulesConfig();
    // Handle case where value is already a BusinessRulesConfig with .rules
    if (typeof value === "object" && !Array.isArray(value) && "rules" in value) {
      return value as BusinessRulesConfig;
    }
    // Handle case where value is a plain array (from backend ruleSet field)
    if (Array.isArray(value)) {
      return { rules: value as any[], combinator: "and", failAction: "flag", outputColumn: "rule_result", failMessage: "" };
    }
    return defaultBusinessRulesConfig();
  }, [value]);
  const ruleCount = countRules(config.rules ?? []);
  const summary = ruleCount > 0
    ? `${ruleCount} rule${ruleCount !== 1 ? "s" : ""} configured`
    : "";

  return (
    <>
      <div className="relative">
        <input
          type="text"
          value={summary}
          readOnly
          placeholder="Click to configure business rules"
          className="w-full border border-outline/30 bg-surface-container-lowest px-3 py-2 pr-8 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none cursor-pointer"
          onClick={() => setModalOpen(true)}
        />
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant/60 hover:text-primary transition-colors"
          aria-label="Open business rules editor"
        >
          <Icon name="checklist_rtl" size={14} />
        </button>
      </div>
      <BusinessRulesModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        value={config}
        columns={upstreamColumns}
        onSave={onChange}
      />
    </>
  );
}

// ── Transform Config Field (modal-based) ────────────────────────────────────

import { TransformConfigModal, type TransformTableColumnDef, type TransformConfigValue } from "@/components/pipeline-workspace/transform-config-modal";

export function TransformConfigField({
  nodeId,
  field,
  value,
  onChange,
}: {
  nodeId: string;
  field: ConfigField;
  value: TransformConfigValue | unknown[] | undefined;
  onChange: (val: TransformConfigValue) => void;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const nodes = useWorkspaceStore((s) => s.nodes);
  const connections = useWorkspaceStore((s) => s.connections);

  const upstreamColumns: Array<{ name: string; type?: string }> = useMemo(() => {
    const cols = resolveUpstreamColumns(nodeId);
    return cols.map((c) => ({ name: c.value, type: c.type || undefined }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodeId, nodes, connections]);

  // Extract metadata from the field's extra properties
  const tableColumns: TransformTableColumnDef[] = (field as any).tableColumns || [];
  const itemLabel: string = (field as any).itemLabel || "Row";

  // Normalize value to TransformConfigValue
  const config: TransformConfigValue = useMemo(() => {
    if (!value) return { items: [] };
    if (typeof value === "object" && !Array.isArray(value) && "items" in (value as any)) {
      return value as TransformConfigValue;
    }
    if (Array.isArray(value)) {
      return { items: value.map((v: any) => ({ id: v.id || `tc-${Math.random().toString(36).slice(2)}`, ...v })) };
    }
    return { items: [] };
  }, [value]);

  const itemCount = config.items.length;
  const summary = itemCount > 0
    ? `${itemCount} ${itemLabel.toLowerCase()}${itemCount !== 1 ? "s" : ""} configured`
    : "";

  return (
    <>
      <div className="relative">
        <input
          type="text"
          value={summary}
          readOnly
          placeholder={`Click ⚙ to configure`}
          className="w-full border border-outline/30 bg-surface-container-lowest px-3 py-2 pr-8 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none cursor-pointer rounded"
          onClick={() => setModalOpen(true)}
        />
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant/60 hover:text-primary transition-colors"
          aria-label="Open configuration"
        >
          <Icon name="settings" size={14} />
        </button>
      </div>
      <TransformConfigModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={field.label || "Configuration"}
        tableColumns={tableColumns}
        columns={upstreamColumns}
        value={config}
        onSave={onChange}
        itemLabel={itemLabel}
      />
    </>
  );
}
