"use client";

import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { useSchemaDiscoveryStore } from "@/stores/schema-discovery-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { usePipelineComponentsStore } from "@/stores/pipeline-components-store";
import { WorkspaceModal, ModalCancelButton, ModalPrimaryButton } from "@/components/pipeline-workspace/workspace-modal";
import type { NodeConfig, MappingEntry } from "@/lib/pipeline-workspace/types";

// ── Types ────────────────────────────────────────────────────────────────────

interface SourceColumn {
  name: string;
  data_type: string;
}

export interface MappingNodeConfigProps {
  nodeId: string;
  config: NodeConfig;
}

type ActiveStep = 1 | 2 | 3;

// ── Step indicator ────────────────────────────────────────────────────────────

function StepIndicator({ step, active, done }: { step: number; active: boolean; done: boolean }) {
  return (
    <div className={`w-6 h-6 flex items-center justify-center text-xs font-label font-bold transition-colors ${
      done ? "bg-tertiary text-on-primary"
      : active ? "bg-primary text-on-primary"
      : "bg-surface-container-high text-on-surface-variant"
    }`}>
      {done ? <Icon name="check" size={12} /> : step}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export function MappingNodeConfig({ nodeId, config }: MappingNodeConfigProps) {
  const updateNodeConfig = useWorkspaceStore((s) => s.updateNodeConfig);

  // ── Resolve upstream node ─────────────────────────────────────────────────
  const connections = useWorkspaceStore((s) => s.connections);
  const nodes = useWorkspaceStore((s) => s.nodes);

  // Walk up the chain to find the best upstream node that has columns/table info.
  // Priority: s3-load / source nodes > other nodes with columns > DDL nodes
  // Checks both canvas node config AND component store config for table data.
  const upstreamNode = useMemo(() => {
    const currentPipelineId = usePipelineBuilderStore.getState().currentPipelineId;
    const componentsMap = currentPipelineId
      ? usePipelineComponentsStore.getState().componentsMap[currentPipelineId] ?? {}
      : {};

    // Helper: check if a node has table info (from canvas config OR component config)
    const nodeHasTable = (node: typeof nodes[0]): boolean => {
      const canvasCfg = node.config as Record<string, unknown>;
      const compCfg = (componentsMap[node.id]?.config ?? {}) as Record<string, unknown>;
      const merged = { ...canvasCfg, ...compCfg };
      return !!((merged.table as string) || (merged.tableName as string) || (merged.selectedTables as string[])?.length);
    };

    const nodeHasColumns = (node: typeof nodes[0]): boolean => {
      const canvasCfg = node.config as Record<string, unknown>;
      const compCfg = (componentsMap[node.id]?.config ?? {}) as Record<string, unknown>;
      const merged = { ...canvasCfg, ...compCfg };
      return !!(
        merged.createTableColumns || merged.tableColumns ||
        (Array.isArray(merged.columns) && (merged.columns as unknown[]).length > 0) ||
        (typeof merged.columns === "string" && (merged.columns as string).trim())
      );
    };

    // First, check ALL direct inbound connections to this node
    const inboundConnections = connections.filter((c) => c.targetNodeId === nodeId);
    
    // Categorize direct upstream nodes
    let s3LoadNode = null;
    let sourceNode = null;
    let otherNodeWithColumns = null;

    for (const conn of inboundConnections) {
      const node = nodes.find((n) => n.id === conn.sourceNodeId);
      if (!node) continue;
      const hasTable = nodeHasTable(node);
      const hasColumns = nodeHasColumns(node);

      if (node.type === "s3-load") {
        s3LoadNode = node;
      } else if ((node.type === "source" || node.type === "source-table" || node.type === "table-input" || node.type === "multi-table-input") && (hasTable || hasColumns)) {
        sourceNode = node;
      } else if ((node.type === "source" || node.type === "source-table" || node.type === "table-input" || node.type === "multi-table-input") && !sourceNode) {
        // Source node without table — still consider it (wizard may not have been completed yet)
        // but at lower priority than one with table data
        sourceNode = node;
      } else if ((hasTable || hasColumns) && !otherNodeWithColumns) {
        otherNodeWithColumns = node;
      }
    }

    // Priority: s3-load > source/connector > any other node with columns
    if (s3LoadNode) return s3LoadNode;
    if (sourceNode) return sourceNode;
    if (otherNodeWithColumns) return otherNodeWithColumns;

    // Fallback: walk up the chain (for indirect connections)
    const visited = new Set<string>();
    let currentId = nodeId;
    for (let depth = 0; depth < 20; depth++) {
      if (visited.has(currentId)) break;
      visited.add(currentId);
      const inbound = connections.find((c) => c.targetNodeId === currentId);
      if (!inbound) return null;
      const node = nodes.find((n) => n.id === inbound.sourceNodeId);
      if (!node) return null;
      if (nodeHasTable(node) || nodeHasColumns(node)) return node;
      currentId = node.id;
    }
    return null;
  }, [connections, nodes, nodeId]);

  const upstreamConnector = useMemo(() => {
    if (!upstreamNode) return "";
    if (upstreamNode.type === "s3-load") return "S3 Load";
    const cfg = upstreamNode.config as Record<string, unknown>;
    return (cfg.connector as string) || (cfg.connectorType as string) || upstreamNode.label || "";
  }, [upstreamNode]);

  // ── Saved config fields (needed before memos that reference them) ──────────

  const savedSourceSchemaName = (config.sourceSchemaName as string) ?? "";
  const savedSourceTableName  = (config.sourceTableName as string) ?? "";
  const savedTargetDatabase   = (config.targetDatabase as string) ?? "";
  const savedTargetSchema     = (config.targetSchema as string) ?? "";
  const savedTargetTable      = (config.targetTable as string) ?? "";
  const savedMappings         = (config.mappingConfig as { mappings?: MappingEntry[] })?.mappings ?? [];

  // ── Local UI state (must be declared before any useMemo that references them)

  const [activeStep, setActiveStep] = useState<ActiveStep>(savedSourceSchemaName ? 2 : 1);
  const [sourceSchemaFilter, setSourceSchemaFilter] = useState("");
  const [sourceSchema, setSourceSchema] = useState(savedSourceSchemaName);
  const [sourceTable, setSourceTable] = useState(savedSourceTableName);
  const [targetDatabase, setTargetDatabase] = useState(savedTargetDatabase);
  const [targetSchema, setTargetSchema] = useState(savedTargetSchema);
  const [targetTable, setTargetTable] = useState(savedTargetTable);

  // ── Build source table list DIRECTLY from upstream node's saved config ────
  // Supports multiple upstream node types:
  //   - source-config-wizard: cfg.schema, cfg.table, cfg.columns
  //   - DDL create-table:     cfg.schema, cfg.tableName, cfg.createTableColumns
  //   - table-input:          cfg.schema, cfg.table, cfg.columns (string)
  //   - s3-load:              cfg.stageName, cfg.columns (inferred from Parquet)
  const sourceSchemaTree = useMemo(() => {
    if (!upstreamNode) return [];
    const cfg = upstreamNode.config as Record<string, unknown>;

    // S3 Load node: use stageName as table, "S3" as schema
    if (upstreamNode.type === "s3-load") {
      const stageName = (cfg.stageName as string) || (cfg.table as string) || "S3 Stage";
      const schemaLabel = "S3";

      // Columns: prefer inferred columns, fall back to empty
      const rawCols = cfg.columns ?? [];
      const columns = Array.isArray(rawCols)
        ? (rawCols as Array<{ name: string; type: string }>)
        : [];

      return [{
        schemaName: schemaLabel,
        tables: [{
          tableName: stageName,
          columns: columns.map((c) => ({ name: c.name, data_type: c.type ?? "VARCHAR" })),
        }],
      }];
    }

    const schemaName = (cfg.schema as string) || (cfg.schema_name as string) || (cfg.schemaName as string) || "";

    // Resolve table name — check all naming conventions (camelCase + snake_case)
    const tableName = (cfg.table as string) || (cfg.tableName as string) || (cfg.table_name as string) || "";

    // Also check selectedTables for table name if direct fields are empty
    const selectedTables = (cfg.selectedTables as string[]) ?? [];
    let resolvedTable = tableName;
    let resolvedSchema = schemaName;
    if (!resolvedTable && selectedTables.length > 0) {
      // selectedTables format: ["schema.table_name"] or ["table_id"]
      const parts = selectedTables[0].split(".");
      if (parts.length === 2) {
        resolvedSchema = resolvedSchema || parts[0];
        resolvedTable = parts[1];
      } else {
        resolvedTable = selectedTables[0];
      }
    }

    // Resolve columns — check all possible storage locations:
    // DDL: cfg.createTableColumns | table-input auto-fetched: cfg.tableColumns
    // source-wizard: cfg.columns (array) | table-input manual: cfg.columns (string)
    const rawCols = cfg.createTableColumns
      ?? cfg.tableColumns
      ?? (typeof cfg.columns === "string" && cfg.columns
          ? (cfg.columns as string).split(",").map((c) => ({ name: c.trim(), type: "VARCHAR" }))
          : cfg.columns)
      ?? [];

    const columns = Array.isArray(rawCols)
      ? (rawCols as Array<{ name: string; type: string }>)
      : [];

    if (!resolvedSchema || !resolvedTable) return [];

    return [{
      schemaName: resolvedSchema,
      tables: [{
        tableName: resolvedTable,
        columns: columns.map((c) => ({ name: c.name, data_type: c.type ?? "VARCHAR" })),
      }],
    }];
  }, [upstreamNode]);

  const filteredSourceSchemas = useMemo(() => {
    const q = sourceSchemaFilter.toLowerCase();
    if (!q) return sourceSchemaTree;
    return sourceSchemaTree
      .map((s) => ({
        ...s,
        tables: s.tables.filter((t) =>
          t.tableName.toLowerCase().includes(q) || s.schemaName.toLowerCase().includes(q),
        ),
      }))
      .filter((s) => s.schemaName.toLowerCase().includes(q) || s.tables.length > 0);
  }, [sourceSchemaTree, sourceSchemaFilter]);

  const sourceColumns: SourceColumn[] = useMemo(() => {
    const sc = sourceSchemaTree.find((s) => s.schemaName === sourceSchema);
    const tbl = sc?.tables.find((t) => t.tableName === sourceTable);
    return tbl?.columns ?? [];
  }, [sourceSchemaTree, sourceSchema, sourceTable]);

  // Auto-select the only table when the upstream node has exactly one configured
  useEffect(() => {
    if (sourceSchemaTree.length === 1 && sourceSchemaTree[0].tables.length === 1 && !sourceSchema) {
      const sc = sourceSchemaTree[0];
      const tbl = sc.tables[0];
      setSourceSchema(sc.schemaName);
      setSourceTable(tbl.tableName);
      updateNodeConfig(nodeId, { sourceSchemaName: sc.schemaName, sourceTableName: tbl.tableName });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceSchemaTree]);

  // ── Pipeline runtime context (target) ────────────────────────────────────
  const currentPipelineId = usePipelineBuilderStore((s) => s.currentPipelineId);
  const pipelines = usePipelineBuilderStore((s) => s.pipelines);

  // Auto-infer S3 Load columns if upstream is s3-load with no columns yet
  useEffect(() => {
    if (!upstreamNode || upstreamNode.type !== "s3-load") return;
    const cfg = upstreamNode.config as Record<string, unknown>;
    const hasColumns = Array.isArray(cfg.columns) && (cfg.columns as unknown[]).length > 0;
    const stageName = (cfg.stageName as string) || "";
    if (hasColumns || !stageName) return;

    // Infer columns from the stage
    const pipeline = pipelines.find((p) => p.id === currentPipelineId);
    const rtId = (pipeline as Record<string, unknown>)?.systemRuntimeId as string || "";
    if (!rtId) return;

    const { apiClient } = require("@/lib/api/client");
    const fileType = (cfg.fileType as string) || "PARQUET";
    const prefix = (cfg.s3Prefix as string) || "";

    apiClient.post("/schema-discovery/infer-stage-schema", {
      runtime_id: rtId,
      stage_name: stageName,
      file_format: fileType,
      prefix: prefix || undefined,
    }).then((res: { success: boolean; data?: { columns: Array<{ name: string; data_type: string }> } }) => {
      if (res.success && res.data && res.data.columns.length > 0) {
        const inferredCols = res.data.columns.map((c) => ({
          name: c.name,
          type: c.data_type,
          nullable: true,
          isPii: false,
        }));
        // Update the S3 Load node's config with inferred columns
        updateNodeConfig(upstreamNode.id, {
          columns: inferredCols,
          schema: "S3",
          table: stageName,
        });
      }
    }).catch(() => { /* non-critical */ });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [upstreamNode, currentPipelineId, pipelines]);

  // ── Pipeline runtime context (target) ────────────────────────────────────
  const discoveryContext = useMemo(() => {
    const pipeline = pipelines.find((p) => p.id === currentPipelineId);
    if (pipeline?.systemRuntimeId) {
      return { runtimeId: pipeline.systemRuntimeId };
    }
    // Fallback: inherit from project's default runtime or sibling pipeline
    if (pipeline?.pipelineProjectId) {
      const sibling = pipelines.find(
        (p) => p.pipelineProjectId === pipeline.pipelineProjectId && p.systemRuntimeId
      );
      if (sibling?.systemRuntimeId) {
        return { runtimeId: sibling.systemRuntimeId };
      }
    }
    return {};
  }, [pipelines, currentPipelineId]);

  // Target: runtime schema discovery
  const schemaTree = useSchemaDiscoveryStore((s) => s.schemaTree);
  const discoveryColumns = useSchemaDiscoveryStore((s) => s.columns);
  const columnsLoading = useSchemaDiscoveryStore((s) => s.columnsLoading);
  const fetchSchemaTree = useSchemaDiscoveryStore((s) => s.fetchSchemaTree);
  const fetchTableColumns = useSchemaDiscoveryStore((s) => s.fetchTableColumns);

  // ── Bootstrap ─────────────────────────────────────────────────────────────

  useEffect(() => { fetchSchemaTree(discoveryContext); }, [fetchSchemaTree, discoveryContext]);

  // Restore target columns on re-open
  const didRestoreTarget = useRef(false);
  useEffect(() => {
    if (didRestoreTarget.current) return;
    if (savedTargetDatabase && savedTargetSchema && savedTargetTable) {
      didRestoreTarget.current = true;
      fetchTableColumns(savedTargetDatabase, savedTargetSchema, savedTargetTable, discoveryContext);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Target options ────────────────────────────────────────────────────────

  const targetDatabaseOptions = useMemo(
    () => schemaTree.map((d) => ({ label: d.name, value: d.name })),
    [schemaTree],
  );

  const targetSchemaOptions = useMemo(() => {
    const db = schemaTree.find((d) => d.name === targetDatabase);
    return db?.schemas.map((s) => ({ label: s.name, value: s.name })) ?? [];
  }, [schemaTree, targetDatabase]);

  const targetTableOptions = useMemo(() => {
    const db = schemaTree.find((d) => d.name === targetDatabase);
    const sc = db?.schemas.find((s) => s.name === targetSchema);
    return sc?.tables.map((t) => ({ label: t.name, value: t.name })) ?? [];
  }, [schemaTree, targetDatabase, targetSchema]);

  const targetTableKey = targetDatabase && targetSchema && targetTable
    ? `${targetDatabase}.${targetSchema}.${targetTable}` : null;

  const targetColumns: SourceColumn[] = useMemo(() => {
    if (!targetTableKey) return [];
    return (discoveryColumns[targetTableKey] ?? []).map((c) => ({ name: c.name, data_type: c.data_type }));
  }, [discoveryColumns, targetTableKey]);

  // ── Modal state ───────────────────────────────────────────────────────────

  const [mappingModalOpen, setMappingModalOpen] = useState(false);
  const [pendingRows, setPendingRows] = useState<Array<{ src: string; tgt: string }>>([{ src: "", tgt: "" }]);

  // ── Step completion ───────────────────────────────────────────────────────

  const step1Done = !!sourceSchema && !!sourceTable;
  const step2Done = !!targetDatabase && !!targetSchema && !!targetTable;

  // ── Handlers — Source ─────────────────────────────────────────────────────

  const handleSelectSourceTable = useCallback((schemaName: string, tableName: string) => {
    setSourceSchema(schemaName);
    setSourceTable(tableName);
    updateNodeConfig(nodeId, { sourceSchemaName: schemaName, sourceTableName: tableName, mappingConfig: { sourceSchema: schemaName, targetSchema: null, mappings: [] } });
    setActiveStep(2);
  }, [nodeId, updateNodeConfig]);

  // ── Handlers — Target ─────────────────────────────────────────────────────

  const handleTargetDatabaseChange = useCallback((db: string) => {
    setTargetDatabase(db); setTargetSchema(""); setTargetTable("");
    updateNodeConfig(nodeId, { targetDatabase: db, targetSchema: "", targetTable: "" });
  }, [nodeId, updateNodeConfig]);

  const handleTargetSchemaChange = useCallback((sc: string) => {
    setTargetSchema(sc); setTargetTable("");
    updateNodeConfig(nodeId, { targetSchema: sc, targetTable: "" });
  }, [nodeId, updateNodeConfig]);

  const handleTargetTableChange = useCallback((tbl: string) => {
    setTargetTable(tbl);
    updateNodeConfig(nodeId, { targetTable: tbl });
    if (tbl && targetDatabase && targetSchema) {
      fetchTableColumns(targetDatabase, targetSchema, tbl, discoveryContext);
      if (step1Done) setActiveStep(3);
    }
  }, [targetDatabase, targetSchema, fetchTableColumns, discoveryContext, nodeId, updateNodeConfig, step1Done]);


  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col h-full">
      {/* Step bar — numbers only */}
      <div className="flex items-center gap-0 px-4 py-3 border-b border-outline-variant bg-surface-container-low shrink-0">
        {([1, 2, 3] as ActiveStep[]).map((s, i) => (
          <div key={s} className="flex items-center">
            <button type="button" onClick={() => setActiveStep(s)}>
              <StepIndicator step={s} active={activeStep === s} done={s === 1 ? step1Done : s === 2 ? step2Done : false} />
            </button>
            {i < 2 && <div className="w-6 h-px bg-outline-variant mx-1" />}
          </div>
        ))}
        <span className="ml-auto font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
          {savedMappings.length} mapped
        </span>
      </div>

      <div className="flex-1 overflow-y-auto">

        {/* ── Step 1: Source ──────────────────────────────────────────────── */}
        {activeStep === 1 && (
          <div className="p-4 space-y-4">

            {/* Upstream node badge (read-only) */}
            {upstreamNode ? (
              <div className="flex items-center gap-3 px-3 py-2.5 border border-primary bg-primary/5">
                <div className="w-8 h-8 flex items-center justify-center shrink-0 bg-primary text-on-primary">
                  <Icon name="link" size={16} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-on-surface truncate">{upstreamNode.label}</p>
                  <p className="font-mono text-[10px] text-on-surface-variant capitalize">{upstreamConnector}</p>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2 py-8 text-center border border-dashed border-outline-variant">
                <Icon name="link_off" size={28} className="text-on-surface-variant" />
                <p className="text-sm text-on-surface-variant">
                  Connect a source node to this Mapping node first.
                </p>
              </div>
            )}

            {/* Table list — only the tables selected in the upstream node */}
            {upstreamNode && sourceSchemaTree.length > 0 && (
              <div className="space-y-2">
                <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                  Select Source Table
                </p>
                <div className="border border-outline-variant divide-y divide-outline-variant max-h-72 overflow-y-auto">
                  {filteredSourceSchemas.map((sc) => (
                    <SourceSchemaAccordion
                      key={sc.schemaName}
                      schemaName={sc.schemaName}
                      tables={sc.tables}
                      selectedSchema={sourceSchema}
                      selectedTable={sourceTable}
                      onSelectTable={handleSelectSourceTable}
                    />
                  ))}
                </div>
              </div>
            )}

            {upstreamNode && sourceSchemaTree.length === 0 && (
              <div className="flex flex-col items-center gap-2 py-6 text-center border border-dashed border-outline-variant">
                <Icon name="table_chart" size={24} className="text-on-surface-variant" />
                <p className="text-sm text-on-surface-variant">
                  No table selected in the upstream node yet.
                  <br />Configure the upstream node and select a table first.
                </p>
              </div>
            )}

            {/* Step 1 Next button */}
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setActiveStep(2)}
                disabled={!step1Done}
                className="w-full py-2 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest hover:opacity-90 transition-opacity flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Next <Icon name="arrow_forward" size={14} />
              </button>
            </div>
          </div>
        )}

        {/* ── Step 2: Target ──────────────────────────────────────────────── */}
        {activeStep === 2 && (
          <div className="p-4 space-y-4">
            <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
              Select Target Table (Runtime)
            </p>

            <div className="space-y-1">
              <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                Database<span className="text-error ml-0.5">*</span>
              </label>
              <select
                value={targetDatabase}
                onChange={(e) => handleTargetDatabaseChange(e.target.value)}
                className="w-full border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              >
                <option value="">Select Database...</option>
                {targetDatabaseOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                Schema<span className="text-error ml-0.5">*</span>
              </label>
              <select
                value={targetSchema}
                onChange={(e) => handleTargetSchemaChange(e.target.value)}
                disabled={!targetDatabase}
                className="w-full border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none disabled:opacity-40"
              >
                <option value="">Select Schema...</option>
                {targetSchemaOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                Table<span className="text-error ml-0.5">*</span>
              </label>
              <select
                value={targetTable}
                onChange={(e) => handleTargetTableChange(e.target.value)}
                disabled={!targetSchema}
                className="w-full border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none disabled:opacity-40"
              >
                <option value="">Select Table...</option>
                {targetTableOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>

            {columnsLoading && (
              <div className="flex items-center gap-2 text-sm text-on-surface-variant py-2">
                <Icon name="progress_activity" size={14} className="animate-spin text-primary" />
                Loading columns...
              </div>
            )}
            {!columnsLoading && targetColumns.length > 0 && (
              <div className="space-y-1">
                <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
                  {targetColumns.length} columns available
                </p>
                <div className="border border-outline-variant divide-y divide-outline-variant/50 max-h-40 overflow-y-auto">
                  {targetColumns.map((c) => (
                    <div key={c.name} className="flex items-center justify-between px-3 py-1.5">
                      <span className="text-xs text-on-surface font-mono">{c.name}</span>
                      <span className="text-[10px] text-on-surface-variant font-mono">{c.data_type}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {step2Done && (
              <button
                type="button"
                onClick={() => setActiveStep(3)}
                className="w-full py-2 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest hover:opacity-90 transition-opacity flex items-center justify-center gap-2"
              >
                Next
                <Icon name="arrow_forward" size={14} />
              </button>
            )}
          </div>
        )}

        {/* ── Step 3: Column Mapping ──────────────────────────────────────── */}
        {activeStep === 3 && (
          <div className="flex flex-col h-full">
            {(!step1Done || !step2Done) && (
              <div className="flex flex-col items-center gap-2 py-8 text-center px-4">
                <Icon name="swap_horiz" size={28} className="text-on-surface-variant" />
                <p className="text-sm text-on-surface-variant">Complete Source and Target steps first.</p>
              </div>
            )}

            {step1Done && step2Done && (
              <>
                {/* Source → Target chips */}
                <div className="flex flex-wrap gap-2 items-center px-4 pt-4 pb-2 shrink-0">
                  <span className="inline-flex items-center gap-1 px-2 py-1 bg-surface-container-high font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
                    <Icon name="input" size={12} />{sourceSchema}.{sourceTable}
                  </span>
                  <Icon name="arrow_forward" size={13} className="text-on-surface-variant" />
                  <span className="inline-flex items-center gap-1 px-2 py-1 bg-surface-container-high font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
                    <Icon name="output" size={12} />{targetSchema}.{targetTable}
                  </span>
                </div>

                {/* Saved mappings list (read-only summary) */}
                <div className="flex-1 overflow-y-auto px-4 pb-2 space-y-1.5">
                  {savedMappings.length === 0 ? (
                    <div className="flex flex-col items-center gap-2 py-10 text-center">
                      <Icon name="swap_horiz" size={24} className="text-on-surface-variant/40" />
                      <p className="text-sm text-on-surface-variant">No mappings yet.</p>
                      <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
                        Click <span className="text-primary">Add Mapping</span> below
                      </p>
                    </div>
                  ) : (
                    savedMappings.map((m, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-2 px-3 py-2 border border-outline-variant bg-surface-container-lowest group"
                      >
                        <span className="flex-1 text-xs font-mono text-primary truncate">{m.sourceColumn || "—"}</span>
                        <Icon name="arrow_forward" size={12} className="text-on-surface-variant shrink-0" />
                        <span className="flex-1 text-xs font-mono text-on-surface truncate">{m.targetColumn || "—"}</span>
                        <button
                          type="button"
                          onClick={() => {
                            const updated = savedMappings.filter((_, i) => i !== idx);
                            updateNodeConfig(nodeId, { mappingConfig: { mappings: updated } });
                          }}
                          className="opacity-0 group-hover:opacity-100 text-on-surface-variant hover:text-error transition-all"
                          aria-label="Remove mapping"
                        >
                          <Icon name="close" size={13} />
                        </button>
                      </div>
                    ))
                  )}
                </div>

                {/* Footer: Add Mapping button + mapped count + Save */}
                <div className="shrink-0 border-t border-outline-variant">
                  <button
                    type="button"
                    onClick={() => { setPendingRows([{ src: "", tgt: "" }]); setMappingModalOpen(true); }}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-primary hover:bg-surface-container-low transition-colors border-b border-outline-variant"
                  >
                    <Icon name="add" size={16} />
                    Add Mapping
                  </button>
                  <div className="flex items-center justify-between px-4 py-2 border-b border-outline-variant">
                    <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">Mapped</span>
                    <span className="font-label text-[10px] text-on-surface">
                      {savedMappings.filter((m) => m.sourceColumn && m.targetColumn).length} / {savedMappings.length}
                    </span>
                  </div>
                  <div className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => {
                        updateNodeConfig(nodeId, { nodeConfigured: true });
                        useWorkspaceStore.getState().deselectAll();
                      }}
                      className="w-full py-2 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist hover:opacity-90 transition-opacity"
                    >
                      Save
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* ── Column Mapping Modal ─────────────────────────────────────────── */}
        <WorkspaceModal
          open={mappingModalOpen}
          onClose={() => setMappingModalOpen(false)}
          title="Column Mapping"
          icon="swap_horiz"
          iconColor="text-primary"
          maxWidth="max-w-lg"
          footer={
            <>
              <ModalCancelButton onClick={() => setMappingModalOpen(false)} />
              <ModalPrimaryButton
                onClick={() => {
                  const valid = pendingRows.filter((r) => r.src && r.tgt);
                  if (valid.length === 0) return;
                  const usedSrc = new Set(savedMappings.map((m) => m.sourceColumn));
                  const usedTgt = new Set(savedMappings.map((m) => m.targetColumn));
                  const newEntries: MappingEntry[] = valid
                    .filter((r) => !usedSrc.has(r.src) && !usedTgt.has(r.tgt))
                    .map((r) => ({
                      sourceColumn: r.src,
                      sourceType: sourceColumns.find((c) => c.name === r.src)?.data_type ?? "",
                      targetColumn: r.tgt,
                      targetType: targetColumns.find((c) => c.name === r.tgt)?.data_type ?? "",
                      mapped: true,
                    }));
                  updateNodeConfig(nodeId, { mappingConfig: { mappings: [...savedMappings, ...newEntries] } });
                  setMappingModalOpen(false);
                }}
                disabled={pendingRows.every((r) => !r.src || !r.tgt)}
              >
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
              {pendingRows.map((row, idx) => {
                const srcUsedElsewhere = (val: string) =>
                  savedMappings.some((m) => m.sourceColumn === val) ||
                  pendingRows.some((r, i) => i !== idx && r.src === val);
                const tgtUsedElsewhere = (val: string) =>
                  savedMappings.some((m) => m.targetColumn === val) ||
                  pendingRows.some((r, i) => i !== idx && r.tgt === val);

                const isFilled = !!row.src && !!row.tgt;

                return (
                  <div key={idx} className={`grid grid-cols-[1fr_24px_1fr_32px] gap-2 px-4 py-2.5 items-center ${isFilled ? "bg-primary/5" : ""}`}>
                    {/* Source */}
                    <select
                      value={row.src}
                      onChange={(e) => setPendingRows((prev) => prev.map((r, i) => i === idx ? { ...r, src: e.target.value } : r))}
                      className={`w-full border px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none ${row.src ? "border-primary/40 bg-surface-container-lowest" : "border-outline-variant bg-surface-container-low"}`}
                    >
                      <option value="">Select source…</option>
                      {sourceColumns.map((c) => (
                        <option key={c.name} value={c.name} disabled={srcUsedElsewhere(c.name)}>
                          {c.name}{c.data_type ? ` (${c.data_type})` : ""}
                        </option>
                      ))}
                    </select>

                    {/* Arrow */}
                    <Icon name="arrow_forward" size={13} className={isFilled ? "text-primary" : "text-on-surface-variant/30"} />

                    {/* Target */}
                    <select
                      value={row.tgt}
                      onChange={(e) => setPendingRows((prev) => prev.map((r, i) => i === idx ? { ...r, tgt: e.target.value } : r))}
                      className={`w-full border px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none ${row.tgt ? "border-primary/40 bg-surface-container-lowest" : "border-outline-variant bg-surface-container-low"}`}
                    >
                      <option value="">Select target…</option>
                      {targetColumns.map((c) => (
                        <option key={c.name} value={c.name} disabled={tgtUsedElsewhere(c.name)}>
                          {c.name}{c.data_type ? ` (${c.data_type})` : ""}
                        </option>
                      ))}
                    </select>

                    {/* Remove row */}
                    <div className="flex justify-center">
                      {pendingRows.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => setPendingRows((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-1 text-on-surface-variant hover:text-error transition-colors"
                          aria-label="Remove row"
                        >
                          <Icon name="close" size={14} />
                        </button>
                      ) : <span className="w-6" />}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Add column placeholder */}
            <button
              type="button"
              onClick={() => setPendingRows((prev) => [...prev, { src: "", tgt: "" }])}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-primary hover:bg-surface-container-low transition-colors border-t border-dashed border-outline-variant"
            >
              <Icon name="add" size={15} />
              Add Column
            </button>
          </div>
        </WorkspaceModal>
      </div>
    </div>
  );
}

// ── Source Schema Accordion ───────────────────────────────────────────────────

interface SourceSchemaAccordionProps {
  schemaName: string;
  tables: Array<{ tableName: string; columns: SourceColumn[] }>;
  selectedSchema: string;
  selectedTable: string;
  onSelectTable: (schema: string, table: string) => void;
}

function SourceSchemaAccordion({ schemaName, tables, selectedSchema, selectedTable, onSelectTable }: SourceSchemaAccordionProps) {
  // Start open — there is typically only one schema and the user needs to see the tables
  const [open, setOpen] = useState(true);
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-3 py-2 bg-surface-container-low hover:bg-surface-container-high transition-colors"
      >
        <div className="flex items-center gap-2">
          <Icon name="schema" size={14} className="text-primary" />
          <span className="text-sm font-medium text-on-surface">{schemaName}</span>
          <span className="font-label text-[10px] text-on-surface-variant">{tables.length} tables</span>
        </div>
        <Icon name={open ? "expand_less" : "expand_more"} size={16} className="text-on-surface-variant" />
      </button>
      {open && (
        <div className="divide-y divide-outline-variant/50">
          {tables.map((t) => {
            const isActive = selectedSchema === schemaName && selectedTable === t.tableName;
            return (
              <button
                key={t.tableName}
                type="button"
                onClick={() => onSelectTable(schemaName, t.tableName)}
                className={`w-full flex items-center justify-between pl-8 pr-3 py-2 text-left transition-colors ${
                  isActive ? "bg-primary/8 text-primary border-l-2 border-primary" : "hover:bg-surface-container-low text-on-surface"
                }`}
              >
                <div className="flex items-center gap-2">
                  <Icon name="table_chart" size={13} className={isActive ? "text-primary" : "text-on-surface-variant"} />
                  <span className="text-sm">{t.tableName}</span>
                </div>
                <span className="font-label text-[10px] text-on-surface-variant">{t.columns.length} cols</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

