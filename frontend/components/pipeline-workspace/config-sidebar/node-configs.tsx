"use client";

import React, { useMemo, useEffect, useState, useCallback } from "react";
import { useSchemaDiscoveryStore, type SchemaColumn } from "@/stores/schema-discovery-store";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import type { ConfigField } from "@/lib/pipeline-workspace/types";
import {
  connectorAuthConfigs,
  mapAuthFieldsToConfigFields,
} from "@/lib/pipeline-workspace/mock/node-configs-mock";
import { WorkspaceModal, ModalCancelButton, ModalPrimaryButton } from "@/components/pipeline-workspace/workspace-modal";
import { Icon } from "@/components/ui/icon";
import { SidebarHeader, SidebarField, SidebarSelect, SidebarTextInput, SidebarSubValue, SidebarSaveBtn } from "./sidebar-primitives";
import { buildSourceQuery, resolveUpstreamColumns } from "./helpers";

export interface DestNodeConfigProps {
  nodeId: string; label: string; currentConfig: Record<string, unknown>;
  onFieldChange: (f: string, v: unknown) => void; onSave: () => void; onClose: () => void;
}

// ── TableOutputConfig ─────────────────────────────────────────────────────────

export function TableOutputConfig({ nodeId, label, currentConfig, onFieldChange, onSave, onClose }: DestNodeConfigProps) {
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
                  {sourceColumns.map((c) => <option key={c.value} value={c.value}>{c.label}{c.type ? ` (${c.type})` : ""}</option>)}
                </select>
                <Icon name="arrow_forward" size={13} className={row.source && row.target ? "text-primary" : "text-on-surface-variant/30"} />
                <select
                  value={row.target}
                  onChange={(e) => setPendingRows((prev) => prev.map((r, i) => i === idx ? { ...r, target: e.target.value } : r))}
                  className={`w-full border px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none ${row.target ? "border-primary/40 bg-surface-container-lowest" : "border-outline-variant bg-surface-container-low"}`}
                >
                  <option value="">Select target…</option>
                  {targetColumns.map((c) => <option key={c.name} value={c.name}>{c.name}{c.data_type ? ` (${c.data_type})` : ""}</option>)}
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

export function RewriteTableConfig({ nodeId, label, currentConfig, onFieldChange, onSave, onClose }: DestNodeConfigProps) {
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

export function TableUpdateConfig({ nodeId, label, currentConfig, onFieldChange, onSave, onClose }: DestNodeConfigProps) {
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

// ── TableInputConfig ──────────────────────────────────────────────────────────

export function TableInputConfig({ nodeId, label, currentConfig, onFieldChange, onSave, onClose }: {
  nodeId: string; label: string; currentConfig: Record<string, unknown>;
  onFieldChange: (f: string, v: unknown) => void; onSave: () => void; onClose: () => void;
}) {
  const schemaTree = useSchemaDiscoveryStore((s) => s.schemaTree);
  const fetchSchemaTree = useSchemaDiscoveryStore((s) => s.fetchSchemaTree);
  const refetchSchemaTree = useSchemaDiscoveryStore((s) => s.refetchSchemaTree);
  const backgroundLoading = useSchemaDiscoveryStore((s) => s.backgroundLoading);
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
  const columnNames = Array.isArray(currentConfig.columns)
    ? (currentConfig.columns as string[]).join(", ")
    : (typeof currentConfig.columns === "string" ? currentConfig.columns : "");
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
          <div className="flex items-center gap-1.5">
            <div className="flex-1">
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
            </div>
            <button
              type="button"
              onClick={() => refetchSchemaTree(discoveryCtx)}
              disabled={backgroundLoading}
              className="p-1.5 rounded-md text-on-surface-variant/60 hover:text-primary hover:bg-primary/10 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              aria-label="Refresh tables"
              title="Refresh tables from runtime"
            >
              <Icon name="refresh" size={16} className={backgroundLoading ? "animate-spin" : ""} />
            </button>
          </div>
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
            placeholder="e.g. -3600 (seconds) or 2024-01-15 10:00:00"
            icon="edit"
          />
        </SidebarField>
      </div>
      <SidebarSaveBtn onClick={onSave} />
    </div>
  );
}

// ── MultiTableInputConfig ─────────────────────────────────────────────────────

export function MultiTableInputConfig({ nodeId, label, currentConfig, onFieldChange, onSave, onClose }: {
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

// ── ConnectionAuthSection ─────────────────────────────────────────────────────

export function ConnectionAuthSection({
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
