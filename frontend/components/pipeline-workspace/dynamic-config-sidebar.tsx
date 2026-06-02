"use client";

import React, { useMemo, useEffect, useState, useRef, useCallback } from "react";
import { useConnectionIntrospectionStore } from "@/stores/connection-introspection-store";
import { useSchemaDiscoveryStore, type SchemaColumn } from "@/stores/schema-discovery-store";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { usePipelineComponentsStore } from "@/stores/pipeline-components-store";
import { useFileSyncStore } from "@/stores/file-sync-store";
import type { ConfigField, ConditionalVisibility } from "@/lib/pipeline-workspace/types";
import {
  connectorAuthConfigs,
  mapAuthFieldsToConfigFields,
  getRuntimeDatabases,
  getRuntimeSchemas,
  getRuntimeTables,
} from "@/lib/pipeline-workspace/mock/node-configs-mock";
import { SourceConfigWizard } from "@/components/pipeline-workspace/source-config-wizard";
import { WorkspaceModal, ModalCancelButton, ModalPrimaryButton } from "@/components/pipeline-workspace/workspace-modal";
import { CreateTableWizard } from "@/components/pipeline-workspace/create-table-wizard";
import { MappingNodeConfig } from "@/components/pipeline-workspace/mapping-node-config";
import { RunTransformationConfig } from "@/components/pipeline-workspace/run-transformation-config";
import { S3LoadSidebar } from "@/components/pipeline-workspace/s3-load-sidebar";
import { NodeVariablePanel } from "@/components/pipeline-workspace/node-variable-panel";
import { FilterConditionsModal, type FilterConditionRow } from "@/components/pipeline-workspace/filter-conditions-modal";
import { CodeEditorModal } from "@/components/pipeline-workspace/code-editor-modal";
import { RulesTableModal, type RulesTableRow, type RulesTableColumnDef } from "@/components/pipeline-workspace/rules-table-modal";
import { BusinessRulesModal, type BusinessRulesConfig, defaultBusinessRulesConfig } from "@/components/pipeline-workspace/business-rules-modal";
import { generateCodeFromApi } from "@/lib/api/code-generation";
import type { EditorLanguage } from "@/components/ui/code-editor";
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
 * Extracts column options from a single node's config.
 * Returns null when the node holds no column information (pass-through node).
 */
function extractColumnsFromNode(cfg: Record<string, unknown>): Array<{ label: string; value: string }> | null {
  const rawColumns =
    (cfg.createTableColumns as unknown) ??  // DDL create-table
    (cfg.tableColumns as unknown) ??        // table-input auto-fetched
    (cfg.columns as unknown) ??             // source-config-wizard / generic
    null;

  if (rawColumns === null || rawColumns === undefined) {
    // Check selectedColumns fallback
    if (cfg.selectedColumns) {
      const allCols = Object.values(cfg.selectedColumns as Record<string, string[]>).flat();
      if (allCols.length > 0) return allCols.map((col) => ({ label: col, value: col }));
    }
    return null;
  }

  // Comma-separated string (table-input manual field)
  if (typeof rawColumns === "string" && rawColumns.trim()) {
    return rawColumns
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean)
      .map((name) => ({ label: name, value: name }));
  }

  if (Array.isArray(rawColumns) && rawColumns.length > 0) {
    return (rawColumns as Array<{ name: string }>)
      .filter((col) => col && typeof col.name === "string")
      .map((col) => ({ label: col.name, value: col.name }));
  }

  return null;
}

/**
 * Resolves column options by walking up the node chain until a source with
 * columns is found. This lets transform-pipeline chains inherit columns from
 * the original Table Input / source-table node.
 */
function resolveUpstreamColumns(nodeId: string): Array<{ label: string; value: string }> {
  const { nodes, connections } = useWorkspaceStore.getState();
  const visited = new Set<string>();

  // BFS/walk upstream
  let currentId = nodeId;
  for (let depth = 0; depth < 20; depth++) {
    if (visited.has(currentId)) break;
    visited.add(currentId);

    const inbound = connections.find((c) => c.targetNodeId === currentId);
    if (!inbound) break;

    const upstream = nodes.find((n) => n.id === inbound.sourceNodeId);
    if (!upstream) break;

    const cfg = upstream.config as Record<string, unknown>;
    const cols = extractColumnsFromNode(cfg);

    if (cols && cols.length > 0) return cols;

    // Pass-through node (transform-pipeline etc.) — keep walking up
    currentId = upstream.id;
  }

  return [];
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
      className="w-full rounded-lg border border-outline/30 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface placeholder-on-surface-variant/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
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
      className="w-full rounded-lg border border-outline/30 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface placeholder-on-surface-variant/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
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

// ── Shared helpers for destination node configs ───────────────────────────────

function buildSourceQuery(nodeId: string): string {
  const { nodes, connections } = useWorkspaceStore.getState();
  const visited = new Set<string>();
  let currentId = nodeId;
  for (let depth = 0; depth < 20; depth++) {
    if (visited.has(currentId)) break;
    visited.add(currentId);
    const inbound = connections.find((c) => c.targetNodeId === currentId);
    if (!inbound) break;
    const upstream = nodes.find((n) => n.id === inbound.sourceNodeId);
    if (!upstream) break;
    const cfg = upstream.config as Record<string, unknown>;
    const schema = (cfg.schema as string) ?? "";
    const table = (cfg.table as string) ?? (cfg.tableName as string) ?? "";
    if (schema && table) return `SELECT * FROM ${schema}.${table}`;
    currentId = upstream.id;
  }
  return "SELECT * FROM source_data";
}

interface DestNodeConfigProps {
  nodeId: string; label: string; currentConfig: Record<string, unknown>;
  onFieldChange: (f: string, v: unknown) => void; onSave: () => void; onClose: () => void;
}

// ── TableOutputConfig ─────────────────────────────────────────────────────────

function TableOutputConfig({ nodeId, label, currentConfig, onFieldChange, onSave, onClose }: DestNodeConfigProps) {
  const schemaTree = useSchemaDiscoveryStore((s) => s.schemaTree);
  const fetchSchemaTree = useSchemaDiscoveryStore((s) => s.fetchSchemaTree);
  const cachedColumns = useSchemaDiscoveryStore((s) => s.columns);
  const fetchTableColumns = useSchemaDiscoveryStore((s) => s.fetchTableColumns);
  const currentPipelineId = usePipelineBuilderStore((s) => s.currentPipelineId);
  const pipelines = usePipelineBuilderStore((s) => s.pipelines);

  const discoveryCtx = useMemo(() => {
    const p = pipelines.find((p) => p.id === currentPipelineId);
    return p?.systemRuntimeId ? { runtimeId: p.systemRuntimeId } : {};
  }, [pipelines, currentPipelineId]);

  useEffect(() => { if (schemaTree.length === 0) fetchSchemaTree(discoveryCtx); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const previewSql = !!(currentConfig.preview_sql);
  const database = (currentConfig.database as string) ?? "";
  const schema = (currentConfig.schema as string) ?? "";
  const table = (currentConfig.table as string) ?? "";
  const fixDataTypes = (currentConfig.fix_data_types as string) ?? "no";
  const orderBy = (currentConfig.order_by as string) ?? "";
  const writeMode = (currentConfig.write_mode as string) ?? "append";

  // Column mapping stored as array of {source, target} pairs
  const savedMappings = useMemo(() => {
    const raw = currentConfig.column_mapping_pairs;
    if (Array.isArray(raw)) return raw as Array<{ source: string; target: string }>;
    return [];
  }, [currentConfig.column_mapping_pairs]);

  const [colMappingOpen, setColMappingOpen] = useState(false);
  const [pendingRows, setPendingRows] = useState<Array<{ source: string; target: string }>>([{ source: "", target: "" }]);

  const dbNode = schemaTree.find((d) => d.name === database) ?? schemaTree[0];
  const dbValue = database || dbNode?.name || "";
  const schemaNode = dbNode?.schemas.find((s) => s.name === schema) ?? dbNode?.schemas[0];
  const schemaValue = schema || schemaNode?.name || "";
  const tables = schemaNode?.tables ?? [];

  // Target columns from selected table
  const colKey = dbValue && schemaValue && table ? `${dbValue}.${schemaValue}.${table}` : "";
  const targetColumns: SchemaColumn[] = colKey ? (cachedColumns[colKey] ?? []) : [];

  // Source columns from upstream node
  const sourceColumns = useMemo(() => resolveUpstreamColumns(nodeId), [nodeId]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleOpenMapping = () => {
    if (table && colKey && !cachedColumns[colKey]) {
      fetchTableColumns(dbValue, schemaValue, table, discoveryCtx);
    }
    const initial = savedMappings.length > 0 ? [...savedMappings] : [{ source: "", target: "" }];
    setPendingRows(initial);
    setColMappingOpen(true);
  };

  const handleSaveMapping = () => {
    const valid = pendingRows.filter((r) => r.source && r.target);
    onFieldChange("column_mapping_pairs", valid);
    onFieldChange("column_mapping", valid.map((r) => `${r.target}=${r.source}`).join(", "));
    setColMappingOpen(false);
  };

  const sourceQuery = useMemo(() => buildSourceQuery(nodeId), [nodeId]); // eslint-disable-line react-hooks/exhaustive-deps
  const previewSQL = writeMode === "truncate"
    ? `TRUNCATE TABLE ${schemaValue}.${table};\nINSERT INTO ${schemaValue}.${table}\nSELECT * FROM (${sourceQuery})${orderBy ? ` ORDER BY ${orderBy}` : ""}`
    : `INSERT INTO ${schemaValue}.${table}\nSELECT * FROM (${sourceQuery})${orderBy ? ` ORDER BY ${orderBy}` : ""}`;

  const SelectWrapper = ({ children }: { children: React.ReactNode }) => (
    <div className="relative">{children}<Icon name="expand_more" size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant/60" /></div>
  );

  return (
    <div className="flex flex-col h-full border-l border-outline/20 bg-surface-container-lowest">
      <SidebarHeader label={label} subLabel="Table Output" onClose={onClose} />
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {/* Preview SQL toggle */}
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider">Preview SQL</span>
          <button type="button" onClick={() => onFieldChange("preview_sql", !previewSql)}
            className={`relative w-10 h-5 rounded-full transition-colors ${previewSql ? "bg-primary" : "bg-outline/40"}`}>
            <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-surface-container-lowest shadow transition-transform ${previewSql ? "translate-x-5 left-0.5" : "left-0.5"}`} />
          </button>
        </div>
        {previewSql && (
          <pre className="bg-surface-container-low border border-outline/20 p-2 text-xs font-mono text-on-surface-variant overflow-auto max-h-40 whitespace-pre-wrap">{previewSQL}</pre>
        )}

        {/* Database */}
        <SidebarField label="Database">
          <SelectWrapper>
            <select value={dbValue} onChange={(e) => { onFieldChange("database", e.target.value); onFieldChange("schema", ""); onFieldChange("table", ""); }}
              className="w-full appearance-none border border-outline/30 bg-surface-container-lowest px-3 py-2 pr-8 text-sm text-on-surface focus:border-primary focus:outline-none">
              <option value="">[Environment Default]</option>
              {schemaTree.map((d) => <option key={d.name} value={d.name}>{d.name}</option>)}
            </select>
          </SelectWrapper>
          {dbValue && <SidebarSubValue>{dbValue}</SidebarSubValue>}
        </SidebarField>

        {/* Schema */}
        <SidebarField label="Schema">
          <SelectWrapper>
            <select value={schemaValue} onChange={(e) => { onFieldChange("schema", e.target.value); onFieldChange("table", ""); }}
              disabled={!dbNode}
              className="w-full appearance-none border border-outline/30 bg-surface-container-lowest px-3 py-2 pr-8 text-sm text-on-surface focus:border-primary focus:outline-none disabled:opacity-50">
              <option value="">[Environment Default]</option>
              {(dbNode?.schemas ?? []).map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
            </select>
          </SelectWrapper>
          {schemaValue && <SidebarSubValue>{schemaValue}</SidebarSubValue>}
        </SidebarField>

        {/* Target Table */}
        <SidebarField label="Target Table">
          <SelectWrapper>
            <select value={table}
              onChange={(e) => {
                const v = e.target.value;
                onFieldChange("table", v);
                if (v && dbValue && schemaValue) {
                  const k = `${dbValue}.${schemaValue}.${v}`;
                  if (!cachedColumns[k]) fetchTableColumns(dbValue, schemaValue, v, discoveryCtx);
                }
              }}
              disabled={!schemaNode}
              className="w-full appearance-none border border-outline/30 bg-surface-container-lowest px-3 py-2 pr-8 text-sm text-on-surface focus:border-primary focus:outline-none disabled:opacity-50">
              <option value=""></option>
              {tables.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}
            </select>
          </SelectWrapper>
        </SidebarField>

        {/* Fix data type mismatches */}
        <SidebarField label="Fix data type mismatches">
          <SelectWrapper>
            <select value={fixDataTypes} onChange={(e) => onFieldChange("fix_data_types", e.target.value)}
              className="w-full appearance-none border border-outline/30 bg-surface-container-lowest px-3 py-2 pr-8 text-sm text-on-surface focus:border-primary focus:outline-none">
              <option value="no">No</option>
              <option value="yes">Yes</option>
            </select>
          </SelectWrapper>
        </SidebarField>

        {/* Column mapping — opens modal */}
        <SidebarField label="Column mapping">
          <button
            type="button"
            onClick={handleOpenMapping}
            className="w-full flex items-center justify-between border border-outline/30 bg-surface-container-lowest px-3 py-2 text-sm text-left hover:border-blue-400 transition-colors"
          >
            <span className={savedMappings.length > 0 ? "text-on-surface" : "text-on-surface-variant/60"}>
              {savedMappings.length > 0
                ? `${savedMappings.length} column${savedMappings.length > 1 ? "s" : ""} mapped`
                : "Click to configure column mapping…"}
            </span>
            <Icon name="settings" size={14} className="text-on-surface-variant/60 shrink-0" />
          </button>
        </SidebarField>

        {/* Order by */}
        <SidebarField label="Order by" optional>
          <SidebarTextInput value={orderBy} onChange={(v) => onFieldChange("order_by", v)} placeholder="e.g. created_at DESC" icon="edit" />
        </SidebarField>

        {/* Write mode */}
        <SidebarField label="Write mode">
          <SelectWrapper>
            <select value={writeMode} onChange={(e) => onFieldChange("write_mode", e.target.value)}
              className="w-full appearance-none border border-outline/30 bg-surface-container-lowest px-3 py-2 pr-8 text-sm text-on-surface focus:border-primary focus:outline-none">
              <option value="append">Append</option>
              <option value="truncate">Truncate</option>
            </select>
          </SelectWrapper>
        </SidebarField>
      </div>
      <SidebarSaveBtn onClick={onSave} />

      {/* Column Mapping Modal */}
      <WorkspaceModal
        open={colMappingOpen}
        onClose={() => setColMappingOpen(false)}
        title="Column Mapping"
        icon="swap_horiz"
        iconColor="text-primary"
        maxWidth="max-w-lg"
        footer={
          <>
            <ModalCancelButton onClick={() => setColMappingOpen(false)} />
            <ModalPrimaryButton onClick={handleSaveMapping} disabled={pendingRows.every((r) => !r.source || !r.target)}>
              Save
            </ModalPrimaryButton>
          </>
        }
      >
        <div className="flex-1 overflow-y-auto">
          {/* Column headers */}
          <div className="grid grid-cols-[1fr_24px_1fr_32px] gap-2 px-4 py-2.5 bg-surface-container-high border-b border-outline-variant sticky top-0">
            <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Source Column</span>
            <span />
            <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Target Column</span>
            <span />
          </div>

          {/* Mapping rows */}
          <div className="divide-y divide-outline-variant/50">
            {pendingRows.map((row, idx) => (
              <div key={idx} className={`grid grid-cols-[1fr_24px_1fr_32px] gap-2 px-4 py-2.5 items-center ${row.source && row.target ? "bg-primary/5" : ""}`}>
                <select
                  value={row.source}
                  onChange={(e) => setPendingRows((prev) => prev.map((r, i) => i === idx ? { ...r, source: e.target.value } : r))}
                  className={`w-full border px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none ${row.source ? "border-primary/40 bg-surface-container-lowest" : "border-outline-variant bg-surface-container-low"}`}
                >
                  <option value="">Select source…</option>
                  {sourceColumns.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
                <Icon name="arrow_forward" size={13} className={row.source && row.target ? "text-primary" : "text-on-surface-variant/30"} />
                <select
                  value={row.target}
                  onChange={(e) => setPendingRows((prev) => prev.map((r, i) => i === idx ? { ...r, target: e.target.value } : r))}
                  className={`w-full border px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none ${row.target ? "border-primary/40 bg-surface-container-lowest" : "border-outline-variant bg-surface-container-low"}`}
                >
                  <option value="">Select target…</option>
                  {targetColumns.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                </select>
                <div className="flex justify-center">
                  {pendingRows.length > 1 ? (
                    <button type="button" onClick={() => setPendingRows((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1 text-on-surface-variant hover:text-error transition-colors">
                      <Icon name="close" size={14} />
                    </button>
                  ) : <span className="w-6" />}
                </div>
              </div>
            ))}
          </div>

          {/* Add row */}
          <button type="button"
            onClick={() => setPendingRows((prev) => [...prev, { source: "", target: "" }])}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-primary hover:bg-surface-container-low transition-colors border-t border-dashed border-outline-variant">
            <Icon name="add" size={15} />
            Add Column
          </button>
        </div>
      </WorkspaceModal>
    </div>
  );
}

// ── RewriteTableConfig ────────────────────────────────────────────────────────

function RewriteTableConfig({ nodeId, label, currentConfig, onFieldChange, onSave, onClose }: DestNodeConfigProps) {
  const schemaTree = useSchemaDiscoveryStore((s) => s.schemaTree);
  const fetchSchemaTree = useSchemaDiscoveryStore((s) => s.fetchSchemaTree);
  const currentPipelineId = usePipelineBuilderStore((s) => s.currentPipelineId);
  const pipelines = usePipelineBuilderStore((s) => s.pipelines);

  const discoveryCtx = useMemo(() => {
    const p = pipelines.find((p) => p.id === currentPipelineId);
    return p?.systemRuntimeId ? { runtimeId: p.systemRuntimeId } : {};
  }, [pipelines, currentPipelineId]);

  useEffect(() => { if (schemaTree.length === 0) fetchSchemaTree(discoveryCtx); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const previewSql = !!(currentConfig.preview_sql);
  const database = (currentConfig.database as string) ?? "";
  const schema = (currentConfig.schema as string) ?? "";
  const table = (currentConfig.table as string) ?? "";
  const orderBy = (currentConfig.order_by as string) ?? "";

  const dbNode = schemaTree.find((d) => d.name === database) ?? schemaTree[0];
  const dbValue = database || dbNode?.name || "";
  const schemaNode = dbNode?.schemas.find((s) => s.name === schema) ?? dbNode?.schemas[0];
  const schemaValue = schema || schemaNode?.name || "";
  const tables = schemaNode?.tables ?? [];

  const sourceQuery = useMemo(() => buildSourceQuery(nodeId), [nodeId]); // eslint-disable-line react-hooks/exhaustive-deps
  const previewSQL = `CREATE OR REPLACE TABLE ${schemaValue}.${table} AS\nSELECT * FROM (${sourceQuery})${orderBy ? ` ORDER BY ${orderBy}` : ""}`;

  const SelectWrapper = ({ children }: { children: React.ReactNode }) => (
    <div className="relative">{children}<Icon name="expand_more" size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant/60" /></div>
  );

  return (
    <div className="flex flex-col h-full border-l border-outline/20 bg-surface-container-lowest">
      <SidebarHeader label={label} subLabel="Rewrite Table" onClose={onClose} />
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {/* Preview SQL */}
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider">Preview SQL</span>
          <button type="button" onClick={() => onFieldChange("preview_sql", !previewSql)}
            className={`relative w-10 h-5 rounded-full transition-colors ${previewSql ? "bg-primary" : "bg-outline/40"}`}>
            <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-surface-container-lowest shadow transition-transform ${previewSql ? "translate-x-5 left-0.5" : "left-0.5"}`} />
          </button>
        </div>
        {previewSql && <pre className="bg-surface-container-low border border-outline/20 p-2 text-xs font-mono text-on-surface-variant overflow-auto max-h-40 whitespace-pre-wrap">{previewSQL}</pre>}

        {/* Database */}
        <SidebarField label="Database">
          <SelectWrapper>
            <select value={dbValue} onChange={(e) => { onFieldChange("database", e.target.value); onFieldChange("schema", ""); onFieldChange("table", ""); }}
              className="w-full appearance-none border border-outline/30 bg-surface-container-lowest px-3 py-2 pr-8 text-sm text-on-surface focus:border-primary focus:outline-none">
              <option value="">[Environment Default]</option>
              {schemaTree.map((d) => <option key={d.name} value={d.name}>{d.name}</option>)}
            </select>
          </SelectWrapper>
          {dbValue && <SidebarSubValue>{dbValue}</SidebarSubValue>}
        </SidebarField>

        {/* Schema */}
        <SidebarField label="Schema">
          <SelectWrapper>
            <select value={schemaValue} onChange={(e) => { onFieldChange("schema", e.target.value); onFieldChange("table", ""); }} disabled={!dbNode}
              className="w-full appearance-none border border-outline/30 bg-surface-container-lowest px-3 py-2 pr-8 text-sm text-on-surface focus:border-primary focus:outline-none disabled:opacity-50">
              <option value="">[Environment Default]</option>
              {(dbNode?.schemas ?? []).map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
            </select>
          </SelectWrapper>
          {schemaValue && <SidebarSubValue>{schemaValue}</SidebarSubValue>}
        </SidebarField>

        {/* Target table — select from existing tables */}
        <SidebarField label="Target table">
          <SelectWrapper>
            <select
              value={table}
              onChange={(e) => onFieldChange("table", e.target.value)}
              disabled={!schemaNode}
              className="w-full appearance-none border border-outline/30 bg-surface-container-lowest px-3 py-2 pr-8 text-sm text-on-surface focus:border-primary focus:outline-none disabled:opacity-50"
            >
              <option value="">Select table…</option>
              {tables.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}
            </select>
          </SelectWrapper>
        </SidebarField>

        {/* Order by */}
        <SidebarField label="Order by" optional>
          <SidebarTextInput value={orderBy} onChange={(v) => onFieldChange("order_by", v)} placeholder="e.g. created_at DESC" icon="settings" />
        </SidebarField>

      </div>
      <SidebarSaveBtn onClick={onSave} />
    </div>
  );
}

// ── TableUpdateConfig ─────────────────────────────────────────────────────────

function TableUpdateConfig({ nodeId, label, currentConfig, onFieldChange, onSave, onClose }: DestNodeConfigProps) {
  const schemaTree = useSchemaDiscoveryStore((s) => s.schemaTree);
  const fetchSchemaTree = useSchemaDiscoveryStore((s) => s.fetchSchemaTree);
  const currentPipelineId = usePipelineBuilderStore((s) => s.currentPipelineId);
  const pipelines = usePipelineBuilderStore((s) => s.pipelines);

  const discoveryCtx = useMemo(() => {
    const p = pipelines.find((p) => p.id === currentPipelineId);
    return p?.systemRuntimeId ? { runtimeId: p.systemRuntimeId } : {};
  }, [pipelines, currentPipelineId]);

  useEffect(() => { if (schemaTree.length === 0) fetchSchemaTree(discoveryCtx); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const previewSql = !!(currentConfig.preview_sql);
  const database = (currentConfig.database as string) ?? "";
  const schema = (currentConfig.schema as string) ?? "";
  const table = (currentConfig.table as string) ?? "";
  const targetAlias = (currentConfig.target_alias as string) ?? "target";
  const sourceAlias = (currentConfig.source_alias as string) ?? "input";
  const joinExpression = (currentConfig.join_expression as string) ?? "";
  const whenMatched = (currentConfig.when_matched as string) ?? "";
  const updateMapping = (currentConfig.update_mapping as string) ?? "";
  const includeNotMatched = (currentConfig.include_not_matched as string) === "yes";

  const dbNode = schemaTree.find((d) => d.name === database) ?? schemaTree[0];
  const dbValue = database || dbNode?.name || "";
  const schemaNode = dbNode?.schemas.find((s) => s.name === schema) ?? dbNode?.schemas[0];
  const schemaValue = schema || schemaNode?.name || "";
  const tables = schemaNode?.tables ?? [];

  const [executing, setExecuting] = useState(false);
  const [execSuccess, setExecSuccess] = useState(false);
  const [execError, setExecError] = useState<string | null>(null);

  const handleExecute = useCallback(async () => {
    setExecuting(true);
    setExecSuccess(false);
    setExecError(null);
    try {
      // Placeholder: actual execution is handled by the pipeline runner
      await new Promise((resolve) => setTimeout(resolve, 500));
      setExecSuccess(true);
    } catch (e) {
      setExecError(String(e));
    } finally {
      setExecuting(false);
    }
  }, []);

  const sourceQuery = useMemo(() => buildSourceQuery(nodeId), [nodeId]); // eslint-disable-line react-hooks/exhaustive-deps
  const notMatchedClause = includeNotMatched ? `\nWHEN NOT MATCHED THEN INSERT VALUES (...)` : "";
  const previewSQL = `MERGE INTO ${schemaValue}.${table} AS ${targetAlias}\nUSING (${sourceQuery}) AS ${sourceAlias}\nON ${joinExpression || "<join condition>"}\nWHEN MATCHED${whenMatched ? ` AND ${whenMatched}` : ""} THEN UPDATE SET ${updateMapping || "<update mapping>"}${notMatchedClause}`;

  const SelectWrapper = ({ children }: { children: React.ReactNode }) => (
    <div className="relative">{children}<Icon name="expand_more" size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant/60" /></div>
  );

  return (
    <div className="flex flex-col h-full border-l border-outline/20 bg-surface-container-lowest">
      <SidebarHeader label={label} subLabel="Table Update" onClose={onClose} />
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {/* Preview SQL */}
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider">Preview SQL</span>
          <button type="button" onClick={() => onFieldChange("preview_sql", !previewSql)}
            className={`relative w-10 h-5 rounded-full transition-colors ${previewSql ? "bg-primary" : "bg-outline/40"}`}>
            <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-surface-container-lowest shadow transition-transform ${previewSql ? "translate-x-5 left-0.5" : "left-0.5"}`} />
          </button>
        </div>
        {previewSql && <pre className="bg-surface-container-low border border-outline/20 p-2 text-xs font-mono text-on-surface-variant overflow-auto max-h-40 whitespace-pre-wrap">{previewSQL}</pre>}

        {/* Database */}
        <SidebarField label="Database">
          <SelectWrapper>
            <select value={dbValue} onChange={(e) => { onFieldChange("database", e.target.value); onFieldChange("schema", ""); onFieldChange("table", ""); }}
              className="w-full appearance-none border border-outline/30 bg-surface-container-lowest px-3 py-2 pr-8 text-sm text-on-surface focus:border-primary focus:outline-none">
              <option value="">[Environment Default]</option>
              {schemaTree.map((d) => <option key={d.name} value={d.name}>{d.name}</option>)}
            </select>
          </SelectWrapper>
          {dbValue && <SidebarSubValue>{dbValue}</SidebarSubValue>}
        </SidebarField>

        {/* Schema */}
        <SidebarField label="Schema">
          <SelectWrapper>
            <select value={schemaValue} onChange={(e) => { onFieldChange("schema", e.target.value); onFieldChange("table", ""); }} disabled={!dbNode}
              className="w-full appearance-none border border-outline/30 bg-surface-container-lowest px-3 py-2 pr-8 text-sm text-on-surface focus:border-primary focus:outline-none disabled:opacity-50">
              <option value="">[Environment Default]</option>
              {(dbNode?.schemas ?? []).map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
            </select>
          </SelectWrapper>
          {schemaValue && <SidebarSubValue>{schemaValue}</SidebarSubValue>}
        </SidebarField>

        {/* Target Table */}
        <SidebarField label="Target table">
          <SelectWrapper>
            <select value={table} onChange={(e) => onFieldChange("table", e.target.value)} disabled={!schemaNode}
              className="w-full appearance-none border border-outline/30 bg-surface-container-lowest px-3 py-2 pr-8 text-sm text-on-surface focus:border-primary focus:outline-none disabled:opacity-50">
              <option value=""></option>
              {tables.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}
            </select>
          </SelectWrapper>
        </SidebarField>

        {/* Target alias */}
        <SidebarField label="Target alias">
          <SidebarTextInput value={targetAlias} onChange={(v) => onFieldChange("target_alias", v)} placeholder="target" icon="edit" />
        </SidebarField>

        {/* Source alias */}
        <SidebarField label="Source alias">
          <SidebarTextInput value={sourceAlias} onChange={(v) => onFieldChange("source_alias", v)} placeholder="input" icon="edit" />
        </SidebarField>

        {/* Join expression */}
        <SidebarField label="Join expression">
          <div className="relative">
            <input type="text" value={joinExpression} onChange={(e) => onFieldChange("join_expression", e.target.value)}
              placeholder={`e.g. ${targetAlias}.id = ${sourceAlias}.id`}
              className="w-full border border-outline/30 bg-surface-container-lowest px-3 py-2 pr-8 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none" />
            <Icon name="settings" size={14} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant/60" />
          </div>
        </SidebarField>

        {/* When matched (optional) */}
        <SidebarField label="When matched" optional>
          <div className="relative">
            <input type="text" value={whenMatched} onChange={(e) => onFieldChange("when_matched", e.target.value)}
              placeholder="e.g. target.status != 'deleted'"
              className="w-full border border-outline/30 bg-surface-container-lowest px-3 py-2 pr-8 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none" />
            <Icon name="settings" size={14} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant/60" />
          </div>
        </SidebarField>

        {/* Update mapping */}
        <SidebarField label="Update mapping">
          <div className="relative">
            <input type="text" value={updateMapping} onChange={(e) => onFieldChange("update_mapping", e.target.value)}
              placeholder={`e.g. ${targetAlias}.name = ${sourceAlias}.name`}
              className="w-full border border-outline/30 bg-surface-container-lowest px-3 py-2 pr-8 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none" />
            <Icon name="settings" size={14} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant/60" />
          </div>
        </SidebarField>

        {/* Include not matched */}
        <SidebarField label="Include not matched">
          <SelectWrapper>
            <select value={includeNotMatched ? "yes" : "no"} onChange={(e) => onFieldChange("include_not_matched", e.target.value)}
              className="w-full appearance-none border border-outline/30 bg-surface-container-lowest px-3 py-2 pr-8 text-sm text-on-surface focus:border-primary focus:outline-none">
              <option value="no">No</option>
              <option value="yes">Yes</option>
            </select>
          </SelectWrapper>
        </SidebarField>

        {/* Execute */}
        {execSuccess && <p className="text-xs text-green-600 bg-green-50 border border-green-200 px-3 py-2 rounded">✓ Update executed successfully</p>}
        {execError && <p className="text-xs text-red-600 bg-red-50 border border-red-200 px-3 py-2 rounded">{execError}</p>}
        <button type="button" onClick={handleExecute} disabled={!table || !joinExpression || !updateMapping || executing}
          className="w-full flex items-center justify-center gap-2 rounded bg-yellow-600 px-4 py-2 text-sm font-medium text-on-primary hover:bg-yellow-700 disabled:opacity-40">
          {executing ? <><Icon name="hourglass_empty" size={14} className="animate-spin" />Executing...</> : <><Icon name="edit_note" size={14} />Execute Update</>}
        </button>
      </div>
      <SidebarSaveBtn onClick={onSave} />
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
      className="w-full rounded border border-outline/30 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface placeholder-on-surface-variant/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary resize-y"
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

// ── Filter Conditions Field ──────────────────────────────────────────────────

function FilterConditionsField({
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
    return cols.map((c) => ({ name: c.value, type: undefined }));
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

// ── Code Editor Field ────────────────────────────────────────────────────────

function CodeEditorField({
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

// ── Rules Table Field ────────────────────────────────────────────────────────

function RulesTableField({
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
    return cols.map((c) => ({ name: c.value, type: undefined }));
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

// ── Business Rules Field ─────────────────────────────────────────────────────

function BusinessRulesField({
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
    return cols.map((c) => ({ name: c.value, type: undefined }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodeId, nodes, connections]);

  const config = value ?? defaultBusinessRulesConfig();
  const ruleCount = countRules(config.rules);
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

function countRules(rules: Array<{ type: string; children?: Array<{ type: string; children?: unknown[] }> }>): number {
  let count = 0;
  for (const r of rules) {
    if (r.type === "rule") count++;
    else if (r.type === "group" && Array.isArray(r.children)) {
      count += countRules(r.children as Array<{ type: string; children?: Array<{ type: string; children?: unknown[] }> }>);
    }
  }
  return count;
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
    <div className="space-y-3 border-b border-outline/20 pb-4 mb-4">
      <h4 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
        Connection
      </h4>

      {/* Connector type selector */}
      <div className="space-y-1">
        <label className="block text-xs font-medium text-on-surface-variant">
          Connector Type<span className="ml-0.5 text-error">*</span>
        </label>
        <select
          value={selectedConnectorId}
          onChange={(e) => handleConnectorChange(e.target.value)}
          className="w-full rounded border border-outline/30 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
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
          <label className="block text-xs font-medium text-on-surface-variant">
            Authentication Method
            <span className="ml-0.5 text-error">*</span>
          </label>
          <select
            value={selectedAuthMethodId || selectedConnector.authMethods[0]?.id}
            onChange={(e) => handleAuthMethodChange(e.target.value)}
            className="w-full rounded border border-outline/30 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          >
            {selectedConnector.authMethods.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          {selectedAuthMethod?.description && (
            <p className="text-xs text-on-surface-variant/60">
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
            <label className="block text-xs font-medium text-on-surface-variant">
              {field.label}
              {field.validation?.required && (
                <span className="ml-0.5 text-error">*</span>
              )}
            </label>
            {field.description && field.type !== "boolean" && (
              <p className="text-xs text-on-surface-variant/60">{field.description}</p>
            )}
            {field.type === "select" ? (
              <select
                value={(fieldValue as string) ?? ""}
                onChange={(e) =>
                  handleAuthFieldChange(field.name, e.target.value)
                }
                className="w-full rounded border border-outline/30 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              >
                <option value="">Select {field.label}...</option>
                {field.options?.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            ) : field.type === "boolean" ? (
              <label className="flex items-center gap-2 text-sm text-on-surface-variant">
                <input
                  type="checkbox"
                  checked={(fieldValue as boolean) ?? false}
                  onChange={(e) =>
                    handleAuthFieldChange(field.name, e.target.checked)
                  }
                  className="h-4 w-4 rounded border-outline/30 text-primary focus:ring-primary"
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
                className="w-full rounded border border-outline/30 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface placeholder-on-surface-variant/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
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
  const currentPipelineId = usePipelineBuilderStore((s) => s.currentPipelineId);
  const setComponent = usePipelineComponentsStore((s) => s.setComponent);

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

  // Determine if this node needs runtime-aware database/schema/table options
  const isDdlOrTransaction = selectedNode?.type === "ddl" || selectedNode?.type === "transaction"
    || selectedNode?.type === "table-input" || selectedNode?.type === "multi-table-input";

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
    // table-input uses field name "table" for the target table select
    if (field.name === "table" && field.type === "select" && runtimeTableOptions.length > 0) {
      return { ...field, options: runtimeTableOptions };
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
    if (upstreamColumnOptions.length === 0) return field;

    const isSelectType = field.type === "select" || field.type === "multi-select";
    const hasNoOptions = !field.options || (Array.isArray(field.options) && field.options.length === 0);

    // Named column fields (explicit list)
    const isKnownColumnField = DYNAMIC_COLUMN_FIELDS.has(field.name);

    // Field name contains "column" (catches targetColumns, sourceColumns, piiColumns, etc.)
    const nameHasColumn = field.name.toLowerCase().includes("column");

    if (isSelectType && hasNoOptions && (isKnownColumnField || nameHasColumn)) {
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

  // Handle field value change — update workspace draft, component config, and regenerate SQL.
  const handleFieldChange = (fieldName: string, value: unknown) => {
    if (!selectedNodeId || !selectedNode) return;
    updateNodeConfig(selectedNodeId, { [fieldName]: value });
    if (currentPipelineId) {
      const updatedConfig = { ...((selectedNode.config as Record<string, unknown>) ?? {}), [fieldName]: value };
      // Regenerate SQL from the updated config for transform/SQL nodes
      const SKIP_CODE_GEN = new Set([
        "start", "table-input", "multi-table-input",
        "table-output", "rewrite-table", "table-update",
        "mapping", "source", "source-table",
      ]);

      // Check if user has manually modified the code — if so, don't overwrite it
      const existingComponent = usePipelineComponentsStore.getState().componentsMap[currentPipelineId]?.[selectedNodeId];
      const isUserModified = existingComponent?.codeModified ?? false;

      if (!SKIP_CODE_GEN.has(selectedNode.type) && !isUserModified) {
        try {
          import("@/lib/pipeline-workspace/config-code-engine").then(({ generateCode }) => {
            const updatedNode = { ...selectedNode, config: updatedConfig };
            const result = generateCode(updatedNode as Parameters<typeof generateCode>[0], "sql");
            const sql = (result.code || "").trim();
            if (sql && !sql.includes("{{") && !sql.includes("SELECT 1")) {
              setComponent(selectedNodeId, { code: sql, config: updatedConfig }, currentPipelineId);
            } else {
              setComponent(selectedNodeId, { config: updatedConfig }, currentPipelineId);
            }
          });
        } catch {
          setComponent(selectedNodeId, { config: updatedConfig }, currentPipelineId);
        }
      } else {
        // User-modified code or skip-code-gen node — only update config, don't touch code
        setComponent(selectedNodeId, { config: updatedConfig }, currentPipelineId);
      }
    }
  };

  // ── Special-case nodes that have dedicated UIs (must be checked BEFORE the
  //    schema guard so they work even when no config-schema row exists in the DB)

  // Mapping nodes ─────────────────────────────────────────────────────────────
  if (
    selectedNode.type === "transform" && selectedNode.config.transformType === "mapping"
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

  // ── Table Input ──────────────────────────────────────────────────────────────
  if (selectedNode.type === "table-input") {
    return (
      <TableInputConfig
        nodeId={selectedNodeId}
        label={selectedNode.label}
        currentConfig={currentConfig}
        onFieldChange={handleFieldChange}
        onSave={() => { handleFieldChange("nodeConfigured", true); useWorkspaceStore.getState().deselectAll(); }}
        onClose={() => useWorkspaceStore.getState().deselectAll()}
      />
    );
  }

  // ── Multi Table Input ─────────────────────────────────────────────────────────
  if (selectedNode.type === "multi-table-input") {
    return (
      <MultiTableInputConfig
        nodeId={selectedNodeId}
        label={selectedNode.label}
        currentConfig={currentConfig}
        onFieldChange={handleFieldChange}
        onSave={() => { handleFieldChange("nodeConfigured", true); useWorkspaceStore.getState().deselectAll(); }}
        onClose={() => useWorkspaceStore.getState().deselectAll()}
      />
    );
  }

  // ── Table Output ──────────────────────────────────────────────────────────────
  if (selectedNode.type === "table-output") {
    return (
      <TableOutputConfig
        nodeId={selectedNodeId}
        label={selectedNode.label}
        currentConfig={currentConfig}
        onFieldChange={handleFieldChange}
        onSave={() => { handleFieldChange("nodeConfigured", true); useWorkspaceStore.getState().deselectAll(); }}
        onClose={() => useWorkspaceStore.getState().deselectAll()}
      />
    );
  }

  // ── Rewrite Table ─────────────────────────────────────────────────────────────
  if (selectedNode.type === "rewrite-table") {
    return (
      <RewriteTableConfig
        nodeId={selectedNodeId}
        label={selectedNode.label}
        currentConfig={currentConfig}
        onFieldChange={handleFieldChange}
        onSave={() => { handleFieldChange("nodeConfigured", true); useWorkspaceStore.getState().deselectAll(); }}
        onClose={() => useWorkspaceStore.getState().deselectAll()}
      />
    );
  }

  // ── Table Update ──────────────────────────────────────────────────────────────
  if (selectedNode.type === "table-update") {
    return (
      <TableUpdateConfig
        nodeId={selectedNodeId}
        label={selectedNode.label}
        currentConfig={currentConfig}
        onFieldChange={handleFieldChange}
        onSave={() => { handleFieldChange("nodeConfigured", true); useWorkspaceStore.getState().deselectAll(); }}
        onClose={() => useWorkspaceStore.getState().deselectAll()}
      />
    );
  }

  // ── S3 Load ───────────────────────────────────────────────────────────────────
  if (selectedNode.type === "s3-load") {
    return <S3LoadSidebar nodeId={selectedNodeId} />;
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
      case "filter-conditions":
        return (
          <FilterConditionsField
            nodeId={selectedNodeId!}
            field={field}
            value={value as FilterConditionRow[] | undefined}
            onChange={(val) => handleFieldChange(field.name, val)}
          />
        );
      case "code-editor":
        return (
          <CodeEditorField
            field={field}
            value={value as { code: string; language: EditorLanguage } | undefined}
            onChange={(val) => handleFieldChange(field.name, val)}
          />
        );
      case "rules-table":
        return (
          <RulesTableField
            nodeId={selectedNodeId!}
            field={field}
            value={value as RulesTableRow[] | undefined}
            onChange={(val) => handleFieldChange(field.name, val)}
          />
        );
      case "business-rules":
        return (
          <BusinessRulesField
            nodeId={selectedNodeId!}
            field={field}
            value={value as BusinessRulesConfig | undefined}
            onChange={(val) => handleFieldChange(field.name, val)}
          />
        );
      default:
        return (
          <p className="text-xs text-on-surface-variant/60">
            Unsupported field type: {field.type}
          </p>
        );
    }
  };

  // ── Source-table nodes use the wizard ───────────────────────────────────────
  if (selectedNode.type === "source-table") {
    // Show the wizard for source-table nodes (with saved data pre-filled)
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
      <div className="flex h-full flex-col bg-transparent">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-outline/20 px-4 py-3">
          <div>
            <h3 className="text-sm font-medium text-on-surface">Run Transformation</h3>
            <p className="text-xs text-on-surface-variant">Execute a transformation pipeline</p>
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

        {/* Run Transformation config panel */}
        <div className="flex-1 overflow-y-auto px-4 py-3">
          <RunTransformationConfig nodeId={selectedNodeId} />
        </div>

        {/* Save button */}
        <div className="border-t border-outline/20 px-4 py-3">
          <button
            type="button"
            onClick={() => { handleFieldChange("nodeConfigured", true); }}
            className="w-full rounded bg-primary px-4 py-2 text-sm font-medium text-on-primary hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
          >
            Save
          </button>
        </div>
      </div>
    );
  }

  // ── Standard schema-driven form ────────────────────────────────────────────

  return (
    <div className="flex h-full flex-col bg-transparent">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-outline/20 px-4 py-3">
        <div>
          <h3 className="text-sm font-medium text-on-surface">{schema.label}</h3>
          <p className="text-xs text-on-surface-variant">{selectedNode.type}</p>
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
                <label className="block text-xs font-medium text-on-surface-variant">
                  {field.label}
                  {field.validation?.required && (
                    <span className="ml-0.5 text-error">*</span>
                  )}
                </label>
                {field.description && field.type !== "boolean" && (
                  <p className="text-xs text-on-surface-variant/60">{field.description}</p>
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
        <div className="mt-6 border-t border-outline/20 pt-4">
          <button
            type="button"
            onClick={() => setVariableBindingsOpen((prev) => !prev)}
            className="flex w-full items-center justify-between text-left"
            aria-expanded={variableBindingsOpen}
            aria-controls="variable-bindings-section"
          >
            <span className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
              Variable Bindings
            </span>
            <Icon
              name={variableBindingsOpen ? "expand_less" : "expand_more"}
              size={18}
              className="text-on-surface-variant/60"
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
      <div className="border-t border-outline/20 px-4 py-3">
        <button
          type="button"
          onClick={async () => {
            handleFieldChange("nodeConfigured", true);
            // Call backend generate API to get latest code
            if (selectedNode && currentPipelineId) {
              const SKIP_CODE_GEN = new Set([
                "start", "table-input", "multi-table-input",
                "table-output", "rewrite-table", "table-update",
                "mapping", "source", "source-table",
              ]);
              if (!SKIP_CODE_GEN.has(selectedNode.type)) {
                try {
                  const updatedNode = {
                    ...selectedNode,
                    config: { ...((selectedNode.config as Record<string, unknown>) ?? {}), nodeConfigured: true },
                  };
                  const languageMap = await generateCodeFromApi(updatedNode as Parameters<typeof generateCodeFromApi>[0]);
                  const sql = (languageMap.sql || "").trim();
                  if (sql && !sql.includes("{{") && !sql.includes("SELECT 1")) {
                    // Update backend persistence store — code is auto-generated, not user-modified
                    setComponent(selectedNodeId, { code: sql, config: updatedNode.config as Record<string, unknown>, codeModified: false }, currentPipelineId);
                    // Update file-sync-store so the Files view reflects the new code
                    const tabs = usePipelineBuilderStore.getState().tabs;
                    const activeTab = tabs.find((t) => t.isActive);
                    const tabId = activeTab?.id;
                    if (tabId) {
                      const { selectedCodeLanguage } = useWorkspaceStore.getState();
                      const content = languageMap[selectedCodeLanguage] ?? sql;
                      useFileSyncStore.getState().updateNodeFileContent(tabId, selectedNodeId, content, languageMap);
                    }
                    // Persist generatedCode on the node so forward-sync doesn't overwrite with local templates
                    useWorkspaceStore.getState().updateNodeConfig(selectedNodeId, { generatedCode: languageMap });
                  }
                } catch (err) {
                  console.error("[DynamicConfigSidebar] Generate API failed:", err);
                }
              }
            }
            // Close the sidebar
            useWorkspaceStore.getState().deselectAll();
          }}
          className="w-full rounded bg-primary px-4 py-2 text-sm font-medium text-on-primary hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
        >
          Save
        </button>
      </div>
    </div>
  );
}

// ── Shared helpers ────────────────────────────────────────────────────────────

function SidebarHeader({ label, subLabel, onClose }: { label: string; subLabel: string; onClose: () => void }) {
  return (
    <div className="flex items-center justify-between border-b border-outline/20 px-4 py-3 shrink-0">
      <div>
        <h3 className="text-sm font-medium text-on-surface">{label}</h3>
        <p className="text-xs text-on-surface-variant uppercase tracking-wider">{subLabel}</p>
      </div>
      <button type="button" onClick={onClose} className="p-1 text-on-surface-variant hover:text-on-surface transition-colors" aria-label="Close">
        <Icon name="close" size={18} />
      </button>
    </div>
  );
}

function SidebarField({ label, optional, children }: { label: string; optional?: boolean; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-medium text-on-surface-variant">
        {label}
        {optional && <span className="ml-1 text-on-surface-variant/60 font-normal">(optional)</span>}
      </label>
      {children}
    </div>
  );
}

function SidebarSelect({ value, onChange, disabled, children }: {
  value: string; onChange: (v: string) => void; disabled?: boolean; children: React.ReactNode;
}) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className="w-full appearance-none rounded-lg border border-outline/30 bg-surface-container-lowest px-3 py-2 pr-8 text-sm text-on-surface focus:border-primary focus:outline-none disabled:bg-surface-container-low disabled:text-on-surface-variant/50"
      >
        {children}
      </select>
      <Icon name="expand_more" size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant/50" />
    </div>
  );
}

function SidebarTextInput({ value, onChange, placeholder, icon }: {
  value: string; onChange: (v: string) => void; placeholder?: string; icon?: string;
}) {
  return (
    <div className="relative">
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-lg border border-outline/30 bg-surface-container-lowest px-3 py-2 pr-8 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none"
      />
      {icon && <Icon name={icon} size={14} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant/50" />}
    </div>
  );
}

function SidebarSubValue({ children }: { children: React.ReactNode }) {
  return <p className="text-xs text-tertiary font-mono mt-0.5">{children}</p>;
}

function SidebarSaveBtn({ onClick }: { onClick: () => void }) {
  return (
    <div className="border-t border-outline/20 px-4 py-3 shrink-0">
      <button type="button" onClick={onClick} className="w-full rounded-lg bg-primary px-4 py-2 text-sm font-medium text-on-primary hover:opacity-90 transition-opacity focus:outline-none">
        Save
      </button>
    </div>
  );
}

// ── TableInputConfig ──────────────────────────────────────────────────────────

function TableInputConfig({ nodeId, label, currentConfig, onFieldChange, onSave, onClose }: {
  nodeId: string; label: string; currentConfig: Record<string, unknown>;
  onFieldChange: (f: string, v: unknown) => void; onSave: () => void; onClose: () => void;
}) {
  const schemaTree = useSchemaDiscoveryStore((s) => s.schemaTree);
  const fetchSchemaTree = useSchemaDiscoveryStore((s) => s.fetchSchemaTree);
  const cachedColumns = useSchemaDiscoveryStore((s) => s.columns);
  const fetchTableColumns = useSchemaDiscoveryStore((s) => s.fetchTableColumns);
  const currentPipelineId = usePipelineBuilderStore((s) => s.currentPipelineId);
  const pipelines = usePipelineBuilderStore((s) => s.pipelines);

  const discoveryCtx = useMemo(() => {
    const p = pipelines.find((p) => p.id === currentPipelineId);
    return p?.systemRuntimeId ? { runtimeId: p.systemRuntimeId } : {};
  }, [pipelines, currentPipelineId]);

  useEffect(() => {
    if (schemaTree.length === 0) fetchSchemaTree(discoveryCtx);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const previewSql = !!(currentConfig.preview_sql ?? currentConfig.previewSql);
  const database = (currentConfig.database as string) ?? "";
  const schema = (currentConfig.schema as string) ?? "";
  const table = (currentConfig.table as string) ?? "";
  const columnNames = (currentConfig.columns as string) ?? "";
  const timeOffset = (currentConfig.time_offset as string) ?? "";

  const dbNode = schemaTree.find((d) => d.name === database) ?? schemaTree[0];
  const dbValue = database || dbNode?.name || "";
  const schemaNode = dbNode?.schemas.find((s) => s.name === schema) ?? dbNode?.schemas[0];
  const schemaValue = schema || schemaNode?.name || "";
  const tables = schemaNode?.tables ?? [];

  // Column picker state
  const [columnPickerOpen, setColumnPickerOpen] = useState(false);
  const allTableCols: Array<{ name: string; type: string }> = Array.isArray(currentConfig.tableColumns)
    ? (currentConfig.tableColumns as Array<{ name: string; type: string }>)
    : [];
  const selectedColNames = columnNames ? columnNames.split(",").map((c) => c.trim()).filter(Boolean) : allTableCols.map((c) => c.name);
  const [pickerSelected, setPickerSelected] = useState<string[]>(selectedColNames);

  // Sync picker when modal opens
  const handleOpenPicker = () => {
    const current = columnNames ? columnNames.split(",").map((c) => c.trim()).filter(Boolean) : allTableCols.map((c) => c.name);
    setPickerSelected(current.length > 0 ? current : allTableCols.map((c) => c.name));
    setColumnPickerOpen(true);
  };

  const handleSavePicker = () => {
    onFieldChange("columns", pickerSelected.join(", "));
    setColumnPickerOpen(false);
  };

  return (
    <div className="flex flex-col h-full border-l border-outline/20 bg-surface-container-lowest">
      <SidebarHeader label={label} subLabel="Bridge" onClose={onClose} />
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {/* Preview SQL toggle */}
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider">Preview SQL</span>
          <button
            type="button"
            onClick={() => onFieldChange("preview_sql", !previewSql)}
            className={`relative w-10 h-5 rounded-full transition-colors ${previewSql ? "bg-primary" : "bg-outline/40"}`}
            aria-label="Toggle Preview SQL"
          >
            <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-surface-container-lowest shadow transition-transform ${previewSql ? "translate-x-5 left-0.5" : "left-0.5"}`} />
          </button>
        </div>

        {/* Database */}
        <SidebarField label="Database">
          <SidebarSelect value={dbValue} onChange={(v) => { onFieldChange("database", v); onFieldChange("schema", ""); onFieldChange("table", ""); }}>
            <option value="">[Environment Default]</option>
            {schemaTree.map((d) => <option key={d.name} value={d.name}>{d.name}</option>)}
          </SidebarSelect>
          {dbValue && <SidebarSubValue>{dbValue}</SidebarSubValue>}
        </SidebarField>

        {/* Schema */}
        <SidebarField label="Schema">
          <SidebarSelect value={schemaValue} onChange={(v) => { onFieldChange("schema", v); onFieldChange("table", ""); }} disabled={!dbNode}>
            <option value="">[Environment Default]</option>
            {(dbNode?.schemas ?? []).map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
          </SidebarSelect>
          {schemaValue && <SidebarSubValue>{schemaValue}</SidebarSubValue>}
        </SidebarField>

        {/* Target Table */}
        <SidebarField label="Target Table">
          <SidebarSelect
            value={table}
            onChange={(v) => {
              onFieldChange("table", v);
              // Auto-fetch columns and cache them on the node for downstream use
              if (v && dbValue && schemaValue) {
                const colKey = `${dbValue}.${schemaValue}.${v}`;
                if (!cachedColumns[colKey]) {
                  fetchTableColumns(dbValue, schemaValue, v, discoveryCtx).then(() => {
                    const fetched = useSchemaDiscoveryStore.getState().columns[colKey] ?? [];
                    if (fetched.length > 0) {
                      onFieldChange("tableColumns", fetched.map((c) => ({ name: c.name, type: c.data_type })));
                    }
                  });
                } else {
                  const fetched = cachedColumns[colKey] ?? [];
                  if (fetched.length > 0) {
                    onFieldChange("tableColumns", fetched.map((c) => ({ name: c.name, type: c.data_type })));
                  }
                }
              }
            }}
            disabled={!schemaNode}
          >
            <option value=""></option>
            {tables.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}
          </SidebarSelect>
        </SidebarField>

        {/* Column Names */}
        <SidebarField label="Column Names">
          <div className="relative">
            <input
              type="text"
              value={columnNames}
              readOnly
              placeholder={table ? "Click ⚙ to select columns (all by default)" : "Select a table first"}
              className="w-full border border-outline/30 bg-surface-container-lowest px-3 py-2 pr-8 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none cursor-pointer"
              onClick={table ? handleOpenPicker : undefined}
            />
            <button
              type="button"
              onClick={table ? handleOpenPicker : undefined}
              disabled={!table}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant/60 hover:text-primary disabled:opacity-30 transition-colors"
              aria-label="Select columns"
            >
              <Icon name="settings" size={14} />
            </button>
          </div>
        </SidebarField>

        {/* Column picker modal */}
        <WorkspaceModal
          open={columnPickerOpen}
          onClose={() => setColumnPickerOpen(false)}
          title="Select Columns"
          icon="view_column"
          iconColor="text-primary"
          maxWidth="max-w-md"
          footer={
            <>
              <ModalCancelButton onClick={() => setColumnPickerOpen(false)} />
              <ModalPrimaryButton onClick={handleSavePicker}>Apply</ModalPrimaryButton>
            </>
          }
        >
          <div className="flex-1 overflow-y-auto px-4 py-3 space-y-1">
            {allTableCols.length === 0 ? (
              <p className="text-sm text-on-surface-variant/60 py-4 text-center">No columns found. Select a table first.</p>
            ) : (
              <>
                {/* Select all / deselect all */}
                <div className="flex items-center gap-3 pb-2 border-b border-outline/15 mb-2">
                  <input
                    type="checkbox"
                    id="col-select-all"
                    checked={pickerSelected.length === allTableCols.length}
                    onChange={(e) => setPickerSelected(e.target.checked ? allTableCols.map((c) => c.name) : [])}
                    className="w-4 h-4 accent-blue-600"
                  />
                  <label htmlFor="col-select-all" className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider cursor-pointer">
                    {pickerSelected.length === allTableCols.length ? "Deselect All" : "Select All"}
                  </label>
                  <span className="ml-auto text-xs text-on-surface-variant/60">{pickerSelected.length}/{allTableCols.length} selected</span>
                </div>
                {allTableCols.map((col) => (
                  <label key={col.name} className="flex items-center gap-3 px-2 py-1.5 hover:bg-surface-container-low rounded cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pickerSelected.includes(col.name)}
                      onChange={(e) => setPickerSelected((prev) =>
                        e.target.checked ? [...prev, col.name] : prev.filter((n) => n !== col.name)
                      )}
                      className="w-4 h-4 accent-blue-600 shrink-0"
                    />
                    <span className="text-sm text-on-surface flex-1">{col.name}</span>
                    <span className="text-xs text-on-surface-variant/60 font-mono shrink-0">{col.type}</span>
                  </label>
                ))}
              </>
            )}
          </div>
        </WorkspaceModal>

        {/* Time offset */}
        <SidebarField label="Time offset" optional>
          <SidebarTextInput
            value={timeOffset}
            onChange={(v) => onFieldChange("time_offset", v)}
            icon="edit"
          />
        </SidebarField>
      </div>
      <SidebarSaveBtn onClick={onSave} />
    </div>
  );
}

// ── MultiTableInputConfig ─────────────────────────────────────────────────────

function MultiTableInputConfig({ nodeId, label, currentConfig, onFieldChange, onSave, onClose }: {
  nodeId: string; label: string; currentConfig: Record<string, unknown>;
  onFieldChange: (f: string, v: unknown) => void; onSave: () => void; onClose: () => void;
}) {
  const schemaTree = useSchemaDiscoveryStore((s) => s.schemaTree);
  const fetchSchemaTree = useSchemaDiscoveryStore((s) => s.fetchSchemaTree);
  const currentPipelineId = usePipelineBuilderStore((s) => s.currentPipelineId);
  const pipelines = usePipelineBuilderStore((s) => s.pipelines);

  const discoveryCtx = useMemo(() => {
    const p = pipelines.find((p) => p.id === currentPipelineId);
    return p?.systemRuntimeId ? { runtimeId: p.systemRuntimeId } : {};
  }, [pipelines, currentPipelineId]);

  useEffect(() => {
    if (schemaTree.length === 0) fetchSchemaTree(discoveryCtx);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const previewSql = !!(currentConfig.preview_sql ?? currentConfig.previewSql);
  const database = (currentConfig.database as string) ?? "";
  const schema = (currentConfig.schema as string) ?? "";
  const patternType = (currentConfig.pattern_type as string) ?? "like";
  const pattern = (currentConfig.pattern as string) ?? "";
  const castTypes = !!(currentConfig.cast_types);
  const addSourceTable = !!(currentConfig.add_source_table);
  const columns = (currentConfig.columns as string) ?? "";

  const dbNode = schemaTree.find((d) => d.name === database) ?? schemaTree[0];
  const dbValue = database || dbNode?.name || "";
  const schemaNode = dbNode?.schemas.find((s) => s.name === schema) ?? dbNode?.schemas[0];
  const schemaValue = schema || schemaNode?.name || "";

  return (
    <div className="flex flex-col h-full border-l border-outline/20 bg-surface-container-lowest">
      <SidebarHeader label={label} subLabel="Bridge" onClose={onClose} />
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {/* Preview SQL toggle */}
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider">Preview SQL</span>
          <button
            type="button"
            onClick={() => onFieldChange("preview_sql", !previewSql)}
            className={`relative w-10 h-5 rounded-full transition-colors ${previewSql ? "bg-primary" : "bg-outline/40"}`}
            aria-label="Toggle Preview SQL"
          >
            <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-surface-container-lowest shadow transition-transform ${previewSql ? "translate-x-5 left-0.5" : "left-0.5"}`} />
          </button>
        </div>

        {/* Database */}
        <SidebarField label="Database">
          <SidebarSelect value={dbValue} onChange={(v) => { onFieldChange("database", v); onFieldChange("schema", ""); }}>
            <option value="">[Environment Default]</option>
            {schemaTree.map((d) => <option key={d.name} value={d.name}>{d.name}</option>)}
          </SidebarSelect>
          {dbValue && <SidebarSubValue>{dbValue}</SidebarSubValue>}
        </SidebarField>

        {/* Schema */}
        <SidebarField label="Schema">
          <SidebarSelect value={schemaValue} onChange={(v) => onFieldChange("schema", v)} disabled={!dbNode}>
            <option value="">[Environment Default]</option>
            {(dbNode?.schemas ?? []).map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
          </SidebarSelect>
          {schemaValue && <SidebarSubValue>{schemaValue}</SidebarSubValue>}
        </SidebarField>

        {/* Pattern Type */}
        <SidebarField label="Pattern type">
          <SidebarSelect value={patternType} onChange={(v) => onFieldChange("pattern_type", v)}>
            <option value="like">Like</option>
            <option value="regex">Regex</option>
            <option value="prefix">Prefix</option>
          </SidebarSelect>
        </SidebarField>

        {/* Pattern */}
        <SidebarField label="Pattern">
          <SidebarTextInput
            value={pattern}
            onChange={(v) => onFieldChange("pattern", v)}
            placeholder="e.g. SALES_%"
            icon="edit"
          />
        </SidebarField>

        {/* Cast Types */}
        <SidebarField label="Cast types">
          <SidebarSelect value={castTypes ? "yes" : "no"} onChange={(v) => onFieldChange("cast_types", v === "yes")}>
            <option value="no">No</option>
            <option value="yes">Yes</option>
          </SidebarSelect>
        </SidebarField>

        {/* Add Source Table */}
        <SidebarField label="Add source table">
          <SidebarSelect value={addSourceTable ? "yes" : "no"} onChange={(v) => onFieldChange("add_source_table", v === "yes")}>
            <option value="no">No</option>
            <option value="yes">Yes</option>
          </SidebarSelect>
        </SidebarField>

        {/* Columns */}
        <SidebarField label="Columns">
          <SidebarTextInput
            value={columns}
            onChange={(v) => onFieldChange("columns", v)}
            placeholder="Leave empty for SELECT *"
            icon="settings"
          />
        </SidebarField>
      </div>
      <SidebarSaveBtn onClick={onSave} />
    </div>
  );
}

// ── PostProcessingPanel ───────────────────────────────────────────────────────

interface ScalarVarRow { id: string; variable: string; expression: string; }
interface GridVarColumn  { id: string; name: string; }
interface GridVarDataRow { id: string; cells: Record<string, string>; }
interface GridVarRow     { id: string; variable: string; columns: GridVarColumn[]; dataRows: GridVarDataRow[]; }

function newScalarRow(): ScalarVarRow { return { id: `s-${Date.now()}-${Math.random().toString(36).slice(2,6)}`, variable: "", expression: "" }; }
function newGridRow(): GridVarRow {
  const c1 = { id: `c-${Date.now()}-a`, name: "" };
  const c2 = { id: `c-${Date.now()}-b`, name: "" };
  return {
    id: `g-${Date.now()}-${Math.random().toString(36).slice(2,6)}`,
    variable: "",
    columns: [c1, c2],
    dataRows: [{ id: `r-${Date.now()}-1`, cells: { [c1.id]: "", [c2.id]: "" } }],
  };
}

function ScalarVariablesModal({ open, rows, onClose, onSave }: {
  open: boolean; rows: ScalarVarRow[];
  onClose: () => void; onSave: (rows: ScalarVarRow[]) => void;
}) {
  const [pending, setPending] = useState<ScalarVarRow[]>(() => rows.length > 0 ? [...rows] : [newScalarRow()]);
  useEffect(() => { if (open) setPending(rows.length > 0 ? [...rows] : [newScalarRow()]); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = (id: string, field: keyof ScalarVarRow, val: string) =>
    setPending((prev) => prev.map((r) => r.id === id ? { ...r, [field]: val } : r));

  return (
    <WorkspaceModal open={open} onClose={onClose} title="Update Scalar Variables"
      icon="data_object" iconColor="text-primary" maxWidth="max-w-lg"
      footer={<><ModalCancelButton onClick={onClose} /><ModalPrimaryButton onClick={() => { onSave(pending.filter((r) => r.variable.trim())); onClose(); }} disabled={pending.every((r) => !r.variable.trim())}>Save</ModalPrimaryButton></>}>
      <div className="flex-1 overflow-y-auto">
        <div className="grid grid-cols-[1fr_1fr_32px] gap-2 px-4 py-2.5 bg-surface-container-high border-b border-outline-variant sticky top-0">
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Variable Name</span>
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Expression / Value</span>
          <span />
        </div>
        <div className="divide-y divide-outline-variant/50">
          {pending.map((row) => (
            <div key={row.id} className="grid grid-cols-[1fr_1fr_32px] gap-2 px-4 py-2.5 items-center">
              <input value={row.variable} onChange={(e) => update(row.id, "variable", e.target.value)}
                placeholder="variable_name"
                className="border border-outline-variant bg-surface-container-lowest px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none" />
              <input value={row.expression} onChange={(e) => update(row.id, "expression", e.target.value)}
                placeholder="'value' or SQL expr"
                className="border border-outline-variant bg-surface-container-lowest px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none" />
              <button type="button" onClick={() => setPending((prev) => prev.filter((r) => r.id !== row.id))}
                className="p-1 text-on-surface-variant hover:text-error transition-colors">
                <Icon name="close" size={14} />
              </button>
            </div>
          ))}
        </div>
        <button type="button" onClick={() => setPending((prev) => [...prev, newScalarRow()])}
          className="w-full flex items-center justify-center gap-2 px-4 py-3 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-primary hover:bg-surface-container-low transition-colors border-t border-dashed border-outline-variant">
          <Icon name="add" size={15} /> Add Variable
        </button>
      </div>
    </WorkspaceModal>
  );
}

function GridVariablesModal({ open, rows, onClose, onSave }: {
  open: boolean; rows: GridVarRow[];
  onClose: () => void; onSave: (rows: GridVarRow[]) => void;
}) {
  const [pending, setPending] = useState<GridVarRow[]>(() => rows.length > 0 ? [...rows] : [newGridRow()]);
  useEffect(() => { if (open) setPending(rows.length > 0 ? [...rows] : [newGridRow()]); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const uid = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2,5)}`;

  const setVar = (tid: string, variable: string) =>
    setPending(prev => prev.map(t => t.id === tid ? { ...t, variable } : t));

  const addCol = (tid: string) =>
    setPending(prev => prev.map(t => {
      if (t.id !== tid) return t;
      const col = { id: uid("c"), name: "" };
      return { ...t, columns: [...t.columns, col], dataRows: t.dataRows.map(r => ({ ...r, cells: { ...r.cells, [col.id]: "" } })) };
    }));

  const updateCol = (tid: string, cid: string, name: string) =>
    setPending(prev => prev.map(t => t.id !== tid ? t : { ...t, columns: t.columns.map(c => c.id === cid ? { ...c, name } : c) }));

  const removeCol = (tid: string, cid: string) =>
    setPending(prev => prev.map(t => {
      if (t.id !== tid) return t;
      const cells = (r: GridVarDataRow) => { const c = { ...r.cells }; delete c[cid]; return { ...r, cells: c }; };
      return { ...t, columns: t.columns.filter(c => c.id !== cid), dataRows: t.dataRows.map(cells) };
    }));

  const addDataRow = (tid: string) =>
    setPending(prev => prev.map(t => {
      if (t.id !== tid) return t;
      const cells: Record<string, string> = {};
      t.columns.forEach(c => { cells[c.id] = ""; });
      return { ...t, dataRows: [...t.dataRows, { id: uid("r"), cells }] };
    }));

  const updateCell = (tid: string, rid: string, cid: string, val: string) =>
    setPending(prev => prev.map(t => t.id !== tid ? t : {
      ...t, dataRows: t.dataRows.map(r => r.id !== rid ? r : { ...r, cells: { ...r.cells, [cid]: val } })
    }));

  const removeDataRow = (tid: string, rid: string) =>
    setPending(prev => prev.map(t => t.id !== tid ? t : { ...t, dataRows: t.dataRows.filter(r => r.id !== rid) }));

  const removeTable = (tid: string) => setPending(prev => prev.filter(t => t.id !== tid));

  return (
    <WorkspaceModal open={open} onClose={onClose} title="Update Grid Variables"
      icon="table_chart" iconColor="text-primary" maxWidth="max-w-xl"
      footer={<><ModalCancelButton onClick={onClose} /><ModalPrimaryButton onClick={() => { onSave(pending.filter(t => t.variable.trim())); onClose(); }} disabled={pending.every(t => !t.variable.trim())}>Save</ModalPrimaryButton></>}>
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {pending.map((table, ti) => (
          <div key={table.id} className="border border-outline-variant bg-surface-container-lowest p-4 space-y-4">
            {/* Table header: variable name + delete */}
            <div className="flex items-center justify-between">
              <input
                value={table.variable}
                onChange={e => setVar(table.id, e.target.value)}
                placeholder={`Table ${ti + 1}`}
                className="font-medium text-sm text-on-surface bg-transparent border-b border-transparent hover:border-outline-variant focus:border-primary focus:outline-none px-0 py-0.5"
              />
              <button type="button" onClick={() => removeTable(table.id)}
                className="p-1 text-on-surface-variant hover:text-error transition-colors">
                <Icon name="close" size={14} />
              </button>
            </div>

            {/* Columns */}
            <div className="space-y-2">
              <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Columns</span>
              <div className="space-y-1.5">
                {table.columns.map(col => (
                  <div key={col.id} className="flex items-center gap-2">
                    <input
                      value={col.name}
                      onChange={e => updateCol(table.id, col.id, e.target.value)}
                      placeholder="Column name"
                      className="flex-1 border border-outline-variant bg-surface-container px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none"
                    />
                    <button type="button" onClick={() => removeCol(table.id, col.id)}
                      className="p-1 text-on-surface-variant hover:text-error transition-colors shrink-0">
                      <Icon name="close" size={14} />
                    </button>
                  </div>
                ))}
              </div>
              <button type="button" onClick={() => addCol(table.id)}
                className="flex items-center gap-1 text-primary text-sm font-medium hover:opacity-75 transition-opacity">
                <Icon name="add" size={15} /> Add column
              </button>
            </div>

            {/* Rows */}
            {table.columns.length > 0 && (
              <div className="space-y-2">
                <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Rows</span>
                {/* Column header labels */}
                <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${table.columns.length}, 1fr) 32px` }}>
                  {table.columns.map((col, ci) => (
                    <span key={col.id} className="text-xs text-on-surface-variant font-medium truncate">
                      {col.name || `Col ${ci + 1}`}
                    </span>
                  ))}
                  <span />
                </div>
                {/* Data rows */}
                {table.dataRows.map(row => (
                  <div key={row.id} className="grid gap-1.5 items-center" style={{ gridTemplateColumns: `repeat(${table.columns.length}, 1fr) 32px` }}>
                    {table.columns.map(col => (
                      <input key={col.id}
                        value={row.cells[col.id] ?? ""}
                        onChange={e => updateCell(table.id, row.id, col.id, e.target.value)}
                        className="border border-outline-variant bg-surface-container px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none min-w-0"
                      />
                    ))}
                    <button type="button" onClick={() => removeDataRow(table.id, row.id)}
                      className="p-1 text-on-surface-variant hover:text-error transition-colors shrink-0">
                      <Icon name="close" size={14} />
                    </button>
                  </div>
                ))}
                <button type="button" onClick={() => addDataRow(table.id)}
                  className="flex items-center gap-1 text-primary text-sm font-medium hover:opacity-75 transition-opacity">
                  <Icon name="add" size={15} /> Add row
                </button>
              </div>
            )}
          </div>
        ))}

        {/* Add Table */}
        <button type="button" onClick={() => setPending(prev => [...prev, newGridRow()])}
          className="flex items-center gap-1 text-primary text-sm font-medium hover:opacity-75 transition-opacity">
          <Icon name="add" size={15} /> Add Table
        </button>
      </div>
    </WorkspaceModal>
  );
}

function PostProcessingPanel({ currentConfig, onFieldChange }: {
  currentConfig: Record<string, unknown>;
  onFieldChange: (field: string, value: unknown) => void;
}) {
  const pp = (currentConfig.postProcessing as Record<string, unknown>) ?? {};
  const [scalarOpen, setScalarOpen] = useState(false);
  const [gridOpen, setGridOpen]     = useState(false);

  const set = (key: string, value: unknown) => {
    onFieldChange("postProcessing", { ...pp, [key]: value });
  };

  const scalarRows: ScalarVarRow[] = Array.isArray(pp.scalarVariables)
    ? (pp.scalarVariables as ScalarVarRow[]) : [];
  const gridRows: GridVarRow[] = Array.isArray(pp.gridVariables)
    ? (pp.gridVariables as GridVarRow[]) : [];

  return (
    <div className="space-y-4">
      {/* Additional output message — plain text field */}
      <div className="space-y-1.5">
        <label className="block text-sm font-medium text-on-surface-variant">
          Additional output message <span className="text-on-surface-variant/60 font-normal">(optional)</span>
        </label>
        <input
          type="text"
          value={(pp.additionalOutputMessage as string) ?? ""}
          onChange={(e) => set("additionalOutputMessage", e.target.value)}
          placeholder="e.g. Node completed successfully"
          className="w-full border border-outline/30 px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
        />
      </div>

      {/* Scalar variables */}
      <div className="space-y-1.5">
        <label className="block text-sm font-medium text-on-surface-variant">
          Update scalar variables <span className="text-on-surface-variant/60 font-normal">(optional)</span>
        </label>
        <button type="button" onClick={() => setScalarOpen(true)}
          className="w-full flex items-center justify-between border border-outline/30 bg-surface-container-lowest px-3 py-2 text-sm text-left hover:border-blue-400 transition-colors">
          <span className={scalarRows.length > 0 ? "text-on-surface" : "text-on-surface-variant/60"}>
            {scalarRows.length > 0
              ? scalarRows.map((r) => `${r.variable} = ${r.expression || "…"}`).join(", ")
              : "Click ⚙ to configure"}
          </span>
          <Icon name="settings" size={14} className="text-on-surface-variant/60 shrink-0 ml-2" />
        </button>
      </div>

      {/* Grid variables */}
      <div className="space-y-1.5">
        <label className="block text-sm font-medium text-on-surface-variant">
          Update grid variables <span className="text-on-surface-variant/60 font-normal">(optional)</span>
        </label>
        <button type="button" onClick={() => setGridOpen(true)}
          className="w-full flex items-center justify-between border border-outline/30 bg-surface-container-lowest px-3 py-2 text-sm text-left hover:border-blue-400 transition-colors">
          <span className={gridRows.length > 0 ? "text-on-surface" : "text-on-surface-variant/60"}>
            {gridRows.length > 0
              ? gridRows.map((r) => `${r.variable || "?"} (${r.columns?.length ?? 0} cols, ${r.dataRows?.length ?? 0} rows)`).join(", ")
              : "Click ⚙ to configure"}
          </span>
          <Icon name="settings" size={14} className="text-on-surface-variant/60 shrink-0 ml-2" />
        </button>
      </div>

      <ScalarVariablesModal
        open={scalarOpen}
        rows={scalarRows}
        onClose={() => setScalarOpen(false)}
        onSave={(rows) => set("scalarVariables", rows)}
      />
      <GridVariablesModal
        open={gridOpen}
        rows={gridRows}
        onClose={() => setGridOpen(false)}
        onSave={(rows) => set("gridVariables", rows)}
      />
    </div>
  );
}

// ── GenericNodeSummary ────────────────────────────────────────────────────────

function getNodeSummaryItems(
  nodeType: string,
  config: Record<string, unknown>,
): Array<{ label: string; value: string }> {
  const items: Array<{ label: string; value: string }> = [];
  const add = (label: string, value: unknown) => {
    const str = value ? String(value).trim() : "";
    if (str) items.push({ label, value: str });
  };

  if (nodeType === "mapping") {
    const src = config.sourceSchemaName && config.sourceTableName
      ? `${config.sourceSchemaName}.${config.sourceTableName}`
      : (config.sourceTableName as string) ?? "";
    add("Source", src);
    add("Target", (config.targetTable as string) ?? "");
    const mappings = (config.mappingConfig as { mappings?: unknown[] })?.mappings ?? [];
    if (mappings.length) add("Mappings", `${mappings.length} configured`);
  } else if (nodeType === "ddl") {
    add("Table", config.tableName as string);
    add("Schema", config.schema as string);
    const cols = Array.isArray(config.createTableColumns) ? (config.createTableColumns as unknown[]).length : 0;
    if (cols) add("Columns", `${cols} columns`);
  } else if (nodeType === "table-input" || nodeType === "table-output") {
    add("Table", config.table as string);
    add("Schema", config.schema as string);
  } else if (nodeType === "rewrite-table" || nodeType === "table-update") {
    add("Table", config.table as string);
    add("Schema", config.schema as string);
  } else if (nodeType === "custom") {
    add("Pipeline", config.transformationPipeline as string);
  } else {
    let count = 0;
    for (const [key, val] of Object.entries(config)) {
      if (["nodeConfigured", "postProcessing", "generatedCode"].includes(key)) continue;
      if (typeof val === "string" && val.trim() && count < 3) {
        items.push({
          label: key.replace(/([A-Z])/g, " $1").replace(/^./, (s) => s.toUpperCase()),
          value: val,
        });
        count++;
      }
    }
  }

  return items;
}

// ── Inline node name editor ──────────────────────────────────────────────────

function NodeNameHeader({
  nodeId,
  nodeLabel,
  nodeType,
  onClose,
}: {
  nodeId: string;
  nodeLabel: string;
  nodeType: string;
  onClose: () => void;
}) {
  const updateNodeLabel = useWorkspaceStore((s) => s.updateNodeLabel);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(nodeLabel);

  const commit = () => {
    const trimmed = draft.trim();
    if (trimmed && trimmed !== nodeLabel) updateNodeLabel(nodeId, trimmed);
    else setDraft(nodeLabel);
    setEditing(false);
  };

  return (
    <div className="flex items-center justify-between border-b border-outline/20 px-4 py-3 shrink-0">
      <div className="min-w-0 flex-1 mr-2">
        {editing ? (
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") commit();
              if (e.key === "Escape") { setDraft(nodeLabel); setEditing(false); }
            }}
            className="w-full text-sm font-medium text-on-surface border-b border-blue-500 outline-none bg-transparent"
          />
        ) : (
          <button
            type="button"
            onClick={() => { setDraft(nodeLabel); setEditing(true); }}
            className="group flex items-center gap-1.5 text-left w-full"
            title="Click to rename"
          >
            <span className="text-sm font-medium text-on-surface truncate">{nodeLabel}</span>
            <Icon name="edit" size={12} className="text-on-surface-variant/60 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
          </button>
        )}
        <p className="text-xs text-on-surface-variant uppercase tracking-wider mt-0.5">{nodeType}</p>
      </div>
      <button
        type="button"
        onClick={onClose}
        className="p-1 text-on-surface-variant hover:text-on-surface transition-colors shrink-0"
        aria-label="Close"
      >
        <Icon name="close" size={18} />
      </button>
    </div>
  );
}

function GenericNodeSummary({
  nodeId,
  nodeLabel,
  nodeType,
  currentConfig,
  onFieldChange,
  onClose,
}: {
  nodeId: string;
  nodeLabel: string;
  nodeType: string;
  currentConfig: Record<string, unknown>;
  onFieldChange: (field: string, value: unknown) => void;
  onClose: () => void;
}) {
  const [configOpen, setConfigOpen] = useState(true);
  const [postOpen, setPostOpen] = useState(false);
  const summaryItems = getNodeSummaryItems(nodeType, currentConfig);

  return (
    <div className="flex h-full flex-col bg-transparent">
      <NodeNameHeader nodeId={nodeId} nodeLabel={nodeLabel} nodeType={nodeType} onClose={onClose} />

      {/* Accordions */}
      <div className="flex-1 overflow-y-auto">
        <StepAccordion
          step={1}
          title="Configuration"
          completed
          open={configOpen}
          onToggle={() => setConfigOpen((v) => !v)}
        >
          {summaryItems.length > 0 && (
            <div className="space-y-2 text-sm mb-3">
              {summaryItems.map(({ label, value }) => (
                <div key={label} className="flex justify-between gap-2">
                  <span className="text-on-surface-variant shrink-0">{label}</span>
                  <span className="font-medium text-on-surface truncate text-right">{value}</span>
                </div>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() => onFieldChange("nodeConfigured", false)}
            className="w-full rounded border border-blue-300 bg-blue-50 px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-100"
          >
            Edit Configuration
          </button>
        </StepAccordion>

        <StepAccordion
          step={2}
          title="Post-processing"
          completed={false}
          open={postOpen}
          onToggle={() => setPostOpen((v) => !v)}
        >
          <PostProcessingPanel currentConfig={currentConfig} onFieldChange={onFieldChange} />
        </StepAccordion>
      </div>

      {/* Save */}
      <div className="border-t border-outline/20 px-4 py-3 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="w-full rounded bg-primary px-4 py-2 text-sm font-medium text-on-primary hover:opacity-90 focus:outline-none"
        >
          Save
        </button>
      </div>
    </div>
  );
}

// ── BridgeNodeConfigSummary ──────────────────────────────────────────────────

// Shared accordion shell for Connect / Configure steps
function StepAccordion({
  step,
  title,
  completed,
  open,
  onToggle,
  children,
}: {
  step: number;
  title: string;
  completed: boolean;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="border-b border-outline/20 bg-surface-container-lowest">
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-center justify-between px-4 py-3 hover:bg-surface-container-low transition-colors"
      >
        <div className="flex items-center gap-3">
          <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${completed ? "bg-green-500 text-on-primary" : "bg-surface-container-high text-on-surface-variant"}`}>
            {completed ? <Icon name="check" size={14} /> : step}
          </div>
          <span className="text-sm font-medium text-on-surface">{title}</span>
        </div>
        <Icon name={open ? "expand_less" : "expand_more"} size={18} className="text-on-surface-variant/60 shrink-0" />
      </button>
      {open && <div className="px-4 pb-4 pt-2 space-y-4">{children}</div>}
    </div>
  );
}

function ConfigField({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label className="block text-sm font-medium text-on-surface-variant">
        {label}
        {required && <span className="ml-0.5 text-error">*</span>}
      </label>
      {children}
    </div>
  );
}

function BridgeNodeConfigSummary({
  nodeId,
  nodeLabel,
  nodeType,
  connectorName,
  selectedTablesCount,
  currentConfig,
  onFieldChange,
  onClose,
}: {
  nodeId: string;
  nodeLabel: string;
  nodeType: string;
  connectorName: string;
  selectedTablesCount: number;
  currentConfig: Record<string, unknown>;
  onFieldChange: (field: string, value: unknown) => void;
  onClose: () => void;
}) {
  const [connectOpen, setConnectOpen] = useState(false);
  const [configOpen, setConfigOpen] = useState(true);
  const [postOpen, setPostOpen] = useState(false);

  // Introspection store for live schema + table data
  const {
    schemas,
    schemasLoading,
    fetchSchemas,
    tables,
    tablesLoading,
    fetchTables,
    tableMetadata,
    fetchTableMetadata,
  } = useConnectionIntrospectionStore();

  const setFilterBuilderOpen = useWorkspaceStore((s) => s.setFilterBuilderOpen);

  // Derive connector type and auth config from the saved wizard config
  const connectorType = (currentConfig.type as string) || (currentConfig.connector as string) || "";
  const authConfig = (currentConfig.authConfig as Record<string, unknown>) || {};

  const loadType = (currentConfig.loadType as string) ?? "full_load";
  const mode = (currentConfig.mode as string) ?? "basic";
  const selectedSchema = (currentConfig.bridgeSchema as string) ?? "";
  const dataSource = (currentConfig.dataSource as string) ?? "";
  const dataSelection = (currentConfig.dataSelection as string) ?? "";
  const dataSourceFilter = (currentConfig.dataSourceFilter as string) ?? "";
  const combineFilters = (currentConfig.combineFilters as string) ?? "and";
  const rowLimit = (currentConfig.rowLimit as string) ?? "";
  const sqlQuery = (currentConfig.sqlQuery as string) ?? "";

  const isBasic = mode === "basic";
  const configComplete = isBasic ? !!dataSource : !!sqlQuery;

  // Fetch schemas when Configure step opens
  const fetchedSchemas = useRef(false);
  useEffect(() => {
    if (configOpen && isBasic && !fetchedSchemas.current && connectorType && Object.keys(authConfig).length > 0) {
      fetchedSchemas.current = true;
      fetchSchemas(connectorType, authConfig);
    }
  }, [configOpen, isBasic, connectorType, authConfig, fetchSchemas]);

  // Fetch tables when schema is chosen
  const prevSchema = useRef("");
  useEffect(() => {
    if (isBasic && selectedSchema && selectedSchema !== prevSchema.current && connectorType && Object.keys(authConfig).length > 0) {
      prevSchema.current = selectedSchema;
      fetchTables(connectorType, authConfig, selectedSchema);
    }
  }, [isBasic, selectedSchema, connectorType, authConfig, fetchTables]);

  // Fetch column metadata when table is chosen — populate dataSelection
  const prevTable = useRef("");
  useEffect(() => {
    if (isBasic && selectedSchema && dataSource && dataSource !== prevTable.current && connectorType && Object.keys(authConfig).length > 0) {
      prevTable.current = dataSource;
      fetchTableMetadata(connectorType, authConfig, selectedSchema, dataSource);
    }
  }, [isBasic, selectedSchema, dataSource, connectorType, authConfig, fetchTableMetadata]);

  // Auto-populate Data Selection with column names when metadata loads
  useEffect(() => {
    if (tableMetadata && tableMetadata.table_name === dataSource && !dataSelection) {
      const cols = tableMetadata.columns.map((c) => c.column_name).join(", ");
      if (cols) onFieldChange("dataSelection", cols);
    }
  }, [tableMetadata, dataSource, dataSelection, onFieldChange]);

  const SelectWrapper = ({ children }: { children: React.ReactNode }) => (
    <div className="relative">{children}<Icon name="expand_more" size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant/60" /></div>
  );

  return (
    <div className="flex h-full flex-col bg-transparent">
      <NodeNameHeader nodeId={nodeId} nodeLabel={nodeLabel} nodeType={nodeType} onClose={onClose} />

      {/* Accordions */}
      <div className="flex-1 overflow-y-auto">
        {/* Connect accordion */}
        <StepAccordion step={1} title="Connect" completed open={connectOpen} onToggle={() => setConnectOpen((v) => !v)}>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-on-surface-variant">Connector</span><span className="font-medium text-on-surface">{connectorName}</span></div>
            <div className="flex justify-between"><span className="text-on-surface-variant">Tables</span><span className="font-medium text-on-surface">{selectedTablesCount}</span></div>
          </div>
          <button
            type="button"
            onClick={() => onFieldChange("wizardCompleted", false)}
            className="w-full rounded border border-blue-300 bg-blue-50 px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-100"
          >
            Edit Connection
          </button>
        </StepAccordion>

        {/* Post-processing accordion */}
        <StepAccordion step={2} title="Post-processing" completed={false} open={postOpen} onToggle={() => setPostOpen((v) => !v)}>
          <PostProcessingPanel currentConfig={currentConfig} onFieldChange={onFieldChange} />
        </StepAccordion>
      </div>

      {/* Save */}
      <div className="border-t border-outline/20 px-4 py-3 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="w-full rounded bg-primary px-4 py-2 text-sm font-medium text-on-primary hover:opacity-90 focus:outline-none"
        >
          Save
        </button>
      </div>
    </div>
  );
}
