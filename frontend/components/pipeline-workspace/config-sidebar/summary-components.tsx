"use client";

import React, { useMemo, useEffect, useState, useRef } from "react";
import { useConnectionIntrospectionStore } from "@/stores/connection-introspection-store";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { Icon } from "@/components/ui/icon";
import { ScalarVariablesModal, GridVariablesModal } from "./variable-modals";
import type { ScalarVarRow, GridVarRow } from "./variable-modals";

// ── PostProcessingPanel ───────────────────────────────────────────────────────

export function PostProcessingPanel({ currentConfig, onFieldChange }: {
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

// ── getNodeSummaryItems ──────────────────────────────────────────────────────

export function getNodeSummaryItems(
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
  } else if (nodeType === "custom" || nodeType === "action") {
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

// ── NodeNameHeader ───────────────────────────────────────────────────────────

export function NodeNameHeader({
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

// ── GenericNodeSummary ────────────────────────────────────────────────────────

export function GenericNodeSummary({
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

// ── StepAccordion ────────────────────────────────────────────────────────────

export function StepAccordion({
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

// ── ConfigField ──────────────────────────────────────────────────────────────

export function ConfigField({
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

// ── BridgeNodeConfigSummary ──────────────────────────────────────────────────

export function BridgeNodeConfigSummary({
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
