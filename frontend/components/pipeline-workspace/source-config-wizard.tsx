"use client";

import React, { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { Icon } from "@/components/ui/icon";
import { useConnectorsStore } from "@/stores/connectors-store";
import { useDataSourcesStore } from "@/stores/data-sources-store";
import { useConnectionIntrospectionStore } from "@/stores/connection-introspection-store";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { useSchemaDiscoveryStore } from "@/stores/schema-discovery-store";
import { useSemanticModelStore } from "@/stores/semantic-model-store";
import {
  DynamicFormRenderer,
  type DynamicFormRendererHandle,
} from "@/components/data/connection-wizard/dynamic-form-renderer";
import type { AuthField } from "@/lib/mock/generators/connection-wizard";

// ── Types ───────────────────────────────────────────────────────────────────

interface SchemaColumn {
  id: string;
  name: string;
  type: string;
}

interface SchemaTable {
  id: string;
  name: string;
  columns: SchemaColumn[];
}

interface SchemaEntry {
  name: string;
  tables: SchemaTable[];
}

/** Database-level entry wrapping multiple schemas (used by create-table-wizard) */
interface DatabaseEntry {
  name?: string;
  schemas: SchemaEntry[];
}

export interface SourceConfigWizardProps {
  nodeId: string;
  connectorId: string;
  currentConfig: Record<string, unknown>;
  onFieldChange: (fieldName: string, value: unknown) => void;
}

interface WizardStage {
  id: 1 | 2 | 3 | 4;
  label: string;
  icon: string;
}

// ── Constants ───────────────────────────────────────────────────────────────

const STAGES: WizardStage[] = [
  { id: 1, label: "Configure Auth", icon: "lock" },
  { id: 2, label: "Discover Schemas", icon: "schema" },
  { id: 3, label: "Target & Mapping", icon: "swap_horiz" },
  { id: 4, label: "Preview", icon: "preview" },
];

/** Backward-compatible export used by create-table-wizard */
export const mockSchemaTree: DatabaseEntry[] = [];

// ── Component ───────────────────────────────────────────────────────────────

export function SourceConfigWizard({
  nodeId,
  connectorId,
  currentConfig,
  onFieldChange,
}: SourceConfigWizardProps) {
  // ── Stores ──────────────────────────────────────────────────────────────
  const connectors = useConnectorsStore((s) => s.data);
  const dataSources = useDataSourcesStore((s) => s.data);
  const dataSourcesLoading = useDataSourcesStore((s) => s.loading);
  const fetchIfStale = useDataSourcesStore((s) => s.fetchIfStale);
  const {
    testConnection,
    testResult,
    testLoading,
    testError,
    fetchFullMetadata,
    fullMetadata,
    fullMetadataLoading,
    fullMetadataError,
    reset: resetIntrospection,
  } = useConnectionIntrospectionStore();

  // Schema Discovery (for target table selection)
  const schemaTree = useSchemaDiscoveryStore((s) => s.schemaTree);
  const schemaColumns = useSchemaDiscoveryStore((s) => s.columns);
  const fetchSchemaTree = useSchemaDiscoveryStore((s) => s.fetchSchemaTree);
  const fetchTableColumns = useSchemaDiscoveryStore((s) => s.fetchTableColumns);
  const createTableOnRuntime = useSchemaDiscoveryStore((s) => s.createTable);
  const refetchSchemaTree = useSchemaDiscoveryStore((s) => s.refetchSchemaTree);
  const setColumnMapperOpen = useWorkspaceStore((s) => s.setColumnMapperOpen);
  const columnMappings = useWorkspaceStore((s) => s.columnMappings);
  const setColumnMappings = useWorkspaceStore((s) => s.setColumnMappings);

  // Semantic models (for target semantic model selection)
  const semanticModels = useSemanticModelStore((s) => s.data);
  const fetchSemanticModels = useSemanticModelStore((s) => s.fetch);

  // Resolve pipeline's runtime ID for schema discovery
  const currentPipelineId = usePipelineBuilderStore((s) => s.currentPipelineId);
  const pipelines = usePipelineBuilderStore((s) => s.pipelines);
  const discoveryContext = useMemo(() => {
    const currentPipeline = pipelines.find((p) => p.id === currentPipelineId);
    const systemRuntimeId = currentPipeline?.systemRuntimeId;
    if (systemRuntimeId) return { runtimeId: systemRuntimeId };
    return {};
  }, [pipelines, currentPipelineId]);

  // ── Local State ─────────────────────────────────────────────────────────
  const [stage, setStage] = useState<1 | 2 | 3 | 4>(1);
  const [authConfig, setAuthConfig] = useState<Record<string, unknown>>(
    (currentConfig.authConfig as Record<string, unknown>) ?? {},
  );
  const [selectedMethodId, setSelectedMethodId] = useState<string>("");
  const [selectedTables, setSelectedTables] = useState<string[]>(
    (currentConfig.selectedTables as string[]) ?? [],
  );
  const [expandedSchemas, setExpandedSchemas] = useState<Set<string>>(new Set());
  const [showExistingConnections, setShowExistingConnections] = useState(true);
  const [schemaData, setSchemaData] = useState<SchemaEntry[]>([]);

  // Target & Mapping state (Stage 3)
  const [targetDatabase, setTargetDatabase] = useState<string>(
    (currentConfig.targetDatabase as string) ?? "",
  );
  const [targetSchema, setTargetSchema] = useState<string>(
    (currentConfig.targetSchema as string) ?? "",
  );
  const [targetTable, setTargetTable] = useState<string>(
    (currentConfig.targetTable as string) ?? "",
  );
  const [targetColumns, setTargetColumns] = useState<Array<{ name: string; type: string }>>(
    (currentConfig.targetColumns as Array<{ name: string; type: string }>) ?? [],
  );
  const [targetTableMode, setTargetTableMode] = useState<"select-existing" | "create-new" | "semantic-model">(
    (currentConfig.targetTableMode as "select-existing" | "create-new" | "semantic-model") ?? "select-existing",
  );
  const [targetSemanticModelId, setTargetSemanticModelId] = useState<string>(
    (currentConfig.targetSemanticModelId as string) ?? "",
  );
  const [targetTableName, setTargetTableName] = useState<string>(
    (currentConfig.targetTableName as string) ?? "",
  );
  const [ddlExecuting, setDdlExecuting] = useState(false);
  const [ddlError, setDdlError] = useState<string | null>(null);
  const [tableSaved, setTableSaved] = useState(false);

  const formRef = useRef<DynamicFormRendererHandle>(null);

  // ── Connector Matching ──────────────────────────────────────────────────
  const matchedConnector = useMemo(() => {
    if (!connectorId) return null;
    const slug = connectorId.toLowerCase();
    return (
      connectors.find(
        (c) =>
          (c as unknown as { slug?: string }).slug === slug ||
          c.icon === slug ||
          c.name.toLowerCase() === slug ||
          c.icon === connectorId ||
          c.name.toLowerCase() === connectorId.toLowerCase(),
      ) ?? null
    );
  }, [connectorId, connectors]);

  const connectorAuth = useMemo(() => {
    if (!matchedConnector) return null;
    const capabilities = (matchedConnector as unknown as {
      capabilities?: {
        auth_methods?: Array<{
          id: string;
          name: string;
          description: string;
          fields: AuthField[];
        }>;
      };
    }).capabilities;
    if (!capabilities?.auth_methods || capabilities.auth_methods.length === 0) return null;
    return {
      connectorId: matchedConnector.icon ?? connectorId,
      connectorName: matchedConnector.name,
      authMethods: capabilities.auth_methods,
    };
  }, [matchedConnector, connectorId]);

  const authMethods = connectorAuth?.authMethods ?? [];

  useEffect(() => {
    if (authMethods.length > 0 && !selectedMethodId) {
      setSelectedMethodId(authMethods[0].id);
    }
  }, [authMethods, selectedMethodId]);

  // Fetch data sources if cache is empty or stale (triggers connection API)
  useEffect(() => {
    fetchIfStale();
  }, [fetchIfStale]);

  const activeMethod = useMemo(
    () => authMethods.find((m) => m.id === selectedMethodId) ?? null,
    [authMethods, selectedMethodId],
  );

  // ── Matching Data Sources ───────────────────────────────────────────────
  const matchingDataSources = useMemo(() => {
    if (!connectorId) return [];
    const slug = connectorId.toLowerCase();
    return dataSources.filter((ds) => {
      const dsType = ((ds as unknown as Record<string, unknown>).type as string) ?? "";
      const dsConnectorType = ds.connectorType ?? "";
      return (
        dsType.toLowerCase() === slug ||
        dsConnectorType.toLowerCase() === slug ||
        dsConnectorType.toLowerCase().includes(slug) ||
        slug.includes(dsType.toLowerCase())
      );
    });
  }, [connectorId, dataSources]);

  // ── Stage 2: Convert full metadata to local schema tree ─────────────────
  useEffect(() => {
    if (fullMetadata?.schemas) {
      const entries: SchemaEntry[] = fullMetadata.schemas.map((s) => ({
        name: s.schema_name,
        tables: s.tables.map((t) => ({
          id: `${s.schema_name}.${t.table_name}`,
          name: t.table_name,
          columns: t.columns.map((c) => ({
            id: `${s.schema_name}.${t.table_name}.${c.column_name}`,
            name: c.column_name,
            type: c.data_type,
          })),
        })),
      }));
      setSchemaData(entries);
    }
  }, [fullMetadata]);

  // Fetch target schema tree when entering Stage 3
  useEffect(() => {
    if (stage === 3 && discoveryContext.runtimeId) {
      fetchSchemaTree(discoveryContext);
    }
  }, [stage, discoveryContext, fetchSchemaTree]);

  // ── Target table options from schema discovery ──────────────────────────
  const targetDatabaseOptions = useMemo(() => {
    return schemaTree.map((d) => ({ label: d.name, value: d.name }));
  }, [schemaTree]);

  const targetSchemaOptions = useMemo(() => {
    const db = schemaTree.find((d) => d.name === targetDatabase);
    if (!db) return [];
    return db.schemas.map((s) => ({ label: s.name, value: s.name }));
  }, [schemaTree, targetDatabase]);

  const targetTableOptions = useMemo(() => {
    if (!targetDatabase || !targetSchema) return [];
    const db = schemaTree.find((d) => d.name === targetDatabase);
    const sch = db?.schemas.find((s) => s.name === targetSchema);
    return (sch?.tables ?? []).map((t) => ({ label: t.name, value: t.name }));
  }, [schemaTree, targetDatabase, targetSchema]);

  // ── Source columns (from selected tables in Stage 2) ────────────────────
  const sourceColumnsFlat = useMemo(() => {
    const cols: Array<{ name: string; type: string; tableName: string }> = [];
    for (const schema of schemaData) {
      for (const table of schema.tables) {
        if (selectedTables.includes(table.id)) {
          for (const col of table.columns) {
            cols.push({ name: col.name, type: col.type, tableName: table.name });
          }
        }
      }
    }
    return cols;
  }, [schemaData, selectedTables]);

  // Mapping count
  const mappedCount = useMemo(
    () => columnMappings.filter((m) => m.mapped).length,
    [columnMappings],
  );

  // ── Handlers ────────────────────────────────────────────────────────────
  const handleSelectExistingConnection = useCallback(
    (ds: (typeof dataSources)[number]) => {
      const dsAny = ds as unknown as Record<string, unknown>;
      const existingAuth = (dsAny.auth_config as Record<string, unknown>) ?? {};
      setAuthConfig(existingAuth);
      onFieldChange("connectionId", ds.id);
      onFieldChange("authConfig", existingAuth);
      setStage(2);
    },
    [onFieldChange],
  );

  const handleAuthFormChange = useCallback(
    (values: Record<string, unknown>) => {
      setAuthConfig(values);
    },
    [],
  );

  const handleTestConnection = useCallback(async () => {
    const slug = (matchedConnector as unknown as { slug?: string })?.slug
      ?? connectorId.toLowerCase();
    await testConnection(slug, authConfig);
  }, [testConnection, connectorId, matchedConnector, authConfig]);

  const handleFetchMetadata = useCallback(async () => {
    resetIntrospection();
    const slug = (matchedConnector as unknown as { slug?: string })?.slug
      ?? connectorId.toLowerCase();
    await fetchFullMetadata(slug, authConfig);
  }, [fetchFullMetadata, resetIntrospection, connectorId, matchedConnector, authConfig]);

  useEffect(() => {
    if (stage === 2 && Object.keys(authConfig).length > 0) {
      handleFetchMetadata();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  const handleToggleTable = useCallback(
    (tableId: string) => {
      const next = selectedTables.includes(tableId)
        ? selectedTables.filter((id) => id !== tableId)
        : [...selectedTables, tableId];
      setSelectedTables(next);
      onFieldChange("selectedTables", next);
    },
    [onFieldChange, selectedTables],
  );

  const handleToggleSchema = useCallback((schemaName: string) => {
    setExpandedSchemas((prev) => {
      const next = new Set(prev);
      if (next.has(schemaName)) next.delete(schemaName);
      else next.add(schemaName);
      return next;
    });
  }, []);

  // Import source schema as target columns
  const handleImportSourceSchema = useCallback(() => {
    const imported = sourceColumnsFlat.map((c) => ({ name: c.name, type: c.type }));
    setTargetColumns(imported);
    onFieldChange("targetColumns", imported);
  }, [sourceColumnsFlat, onFieldChange]);

  // Handle selecting an existing target table — fetch its columns
  const handleSelectTargetTable = useCallback((table: string) => {
    setTargetTable(table);
    onFieldChange("targetTable", table);
    if (targetDatabase && targetSchema && table) {
      fetchTableColumns(targetDatabase, targetSchema, table, discoveryContext);
    }
  }, [targetDatabase, targetSchema, fetchTableColumns, discoveryContext, onFieldChange]);

  // Sync fetched columns for selected existing table (once per table selection)
  const syncedTargetTableRef = React.useRef("");
  useEffect(() => {
    if (targetTableMode !== "select-existing" || !targetDatabase || !targetSchema || !targetTable) return;
    const key = `${targetDatabase}.${targetSchema}.${targetTable}`;
    if (syncedTargetTableRef.current === key) return;
    const cached = schemaColumns[key];
    if (cached && cached.length > 0) {
      const cols = cached.map((c) => ({ name: c.name, type: c.data_type }));
      setTargetColumns(cols);
      onFieldChange("targetColumns", cols);
      syncedTargetTableRef.current = key;
    }
  }, [schemaColumns, targetDatabase, targetSchema, targetTable, targetTableMode, onFieldChange]);

  // Fetch semantic models when semantic-model mode is selected
  useEffect(() => {
    if (targetTableMode === "semantic-model" && semanticModels.length === 0) {
      void fetchSemanticModels();
    }
  }, [targetTableMode, semanticModels.length, fetchSemanticModels]);

  // Create table on runtime
  const handleCreateTableOnRuntime = useCallback(async () => {
    const name = targetTableName.trim();
    if (!name || !targetSchema || !targetDatabase || targetColumns.length === 0) return;
    setDdlExecuting(true);
    setDdlError(null);

    const result = await createTableOnRuntime(
      {
        database: targetDatabase,
        schema: targetSchema,
        tableName: name,
        columns: targetColumns.map((c) => ({ name: c.name, data_type: c.type, nullable: true })),
        ifNotExists: true,
      },
      discoveryContext,
    );

    setDdlExecuting(false);
    if (result.success) {
      setTableSaved(true);
      setTargetTable(name);
      onFieldChange("targetTable", name);
      refetchSchemaTree(discoveryContext);
    } else {
      setDdlError(result.error ?? "Failed to create table");
    }
  }, [targetTableName, targetSchema, targetDatabase, targetColumns, createTableOnRuntime, discoveryContext, refetchSchemaTree, onFieldChange]);

  // Map columns handler
  const handleMapColumns = useCallback(() => {
    const newMappings = sourceColumnsFlat.map((srcCol) => {
      const displayName = sourceColumnsFlat.length > 0 && new Set(sourceColumnsFlat.map((c) => c.tableName)).size > 1
        ? `${srcCol.tableName}.${srcCol.name}`
        : srcCol.name;
      const matchedTarget = targetColumns.find(
        (c) => c.name.toLowerCase() === srcCol.name.toLowerCase(),
      );
      return {
        sourceColumn: displayName,
        sourceType: srcCol.type,
        destinationColumn: matchedTarget?.name ?? "",
        destinationType: matchedTarget?.type ?? "",
        mapped: !!matchedTarget,
      };
    });
    setColumnMappings(newMappings);
    const destinations = targetColumns.map((c) => ({ name: c.name, type: c.type }));
    setColumnMapperOpen(true, destinations);
  }, [sourceColumnsFlat, targetColumns, setColumnMappings, setColumnMapperOpen]);

  const handleSave = useCallback(() => {
    onFieldChange("authConfig", authConfig);
    onFieldChange("selectedTables", selectedTables);
    onFieldChange("configComplete", true);
    onFieldChange("targetTableMode", targetTableMode);
    onFieldChange("targetDatabase", targetDatabase);
    onFieldChange("targetSchema", targetSchema);
    onFieldChange("targetTable", targetTable);
    onFieldChange("targetColumns", targetColumns);
    if (targetTableMode === "semantic-model") {
      onFieldChange("targetSemanticModelId", targetSemanticModelId);
      const model = semanticModels.find((m) => m.id === targetSemanticModelId);
      onFieldChange("targetSemanticModelName", model?.name ?? "");
    }

    // Save column mappings
    const currentMappings = useWorkspaceStore.getState().columnMappings;
    onFieldChange("columnMappings", currentMappings.filter((m) => m.mapped));
    onFieldChange("mappedColumnCount", currentMappings.filter((m) => m.mapped).length);

    // Store source table details
    if (selectedTables.length > 0 && schemaData.length > 0) {
      for (const schema of schemaData) {
        for (const table of schema.tables) {
          if (selectedTables.includes(table.id)) {
            onFieldChange("database", matchedConnector?.name ?? connectorId);
            onFieldChange("schema", schema.name);
            onFieldChange("table", table.name);
            onFieldChange("columns", table.columns.map((c) => ({
              name: c.name,
              type: c.type,
              nullable: true,
              isPii: false,
            })));
            break;
          }
        }
        break;
      }
    }

    useWorkspaceStore.getState().deselectAll();
  }, [onFieldChange, authConfig, selectedTables, schemaData, matchedConnector, connectorId, targetDatabase, targetSchema, targetTable, targetColumns, targetTableMode, targetSemanticModelId, semanticModels]);

  // ── Can Advance Logic ───────────────────────────────────────────────────
  const canAdvance = useMemo(() => {
    if (stage === 1) return Object.keys(authConfig).length > 0;
    if (stage === 2) return selectedTables.length > 0;
    if (stage === 3) return true; // Target mapping is optional
    return true;
  }, [stage, authConfig, selectedTables]);

  // ── Render ──────────────────────────────────────────────────────────────
  const [hoveredStage, setHoveredStage] = useState<number | null>(null);

  return (
    <div className="flex flex-col h-full">
      {/* Step Indicator — numbers only with hover tooltips + close icon */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-outline-variant bg-surface-container-lowest">
        <div className="flex items-center gap-1">
          {STAGES.map((s, idx) => {
            const isActive = s.id === stage;
            const isCompleted = s.id < stage;
            return (
              <div key={s.id} className="flex items-center gap-1 relative">
                {idx > 0 && (
                  <div className={`w-4 h-px ${isCompleted ? "bg-primary" : "bg-outline-variant"}`} />
                )}
                <button
                  type="button"
                  onClick={() => { if (isCompleted) setStage(s.id); }}
                  disabled={!isCompleted && !isActive}
                  onMouseEnter={() => setHoveredStage(s.id)}
                  onMouseLeave={() => setHoveredStage(null)}
                  className={`w-6 h-6 flex items-center justify-center text-xs font-headline font-bold transition-colors ${
                    isActive
                      ? "bg-primary text-on-primary"
                      : isCompleted
                        ? "bg-tertiary text-on-primary cursor-pointer"
                        : "bg-surface-container-high text-on-surface-variant opacity-50"
                  }`}
                  aria-label={s.label}
                >
                  {isCompleted ? "✓" : s.id}
                </button>
                {/* Tooltip */}
                {hoveredStage === s.id && (
                  <div
                    role="tooltip"
                    aria-label={s.label}
                    className="absolute top-full left-1/2 -translate-x-1/2 mt-1 px-2 py-1 bg-inverse-surface text-inverse-on-surface text-[10px] font-label whitespace-nowrap z-50 shadow-md"
                  >
                    {s.label}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => useWorkspaceStore.getState().deselectAll()}
          className="p-1.5 text-on-surface-variant hover:text-error hover:bg-error/5 transition-colors border border-outline-variant/30"
          aria-label="Close wizard"
        >
          <Icon name="close" size={18} />
        </button>
      </div>

      {/* Stage Content */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
        {stage === 1 && renderStage1()}
        {stage === 2 && renderStage2()}
        {stage === 3 && renderStage3()}
        {stage === 4 && renderStage4()}
      </div>

      {/* Navigation Footer */}
      <div className="flex items-center justify-between px-4 py-3 border-t border-outline-variant bg-surface-container-lowest">
        <button
          type="button"
          onClick={() => setStage((prev) => (prev > 1 ? ((prev - 1) as 1 | 2 | 3 | 4) : prev))}
          disabled={stage === 1}
          className="px-3 py-1.5 text-xs font-label text-on-surface-variant border border-outline-variant hover:bg-surface-container-high disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
        >
          Back
        </button>
        {stage < 4 ? (
          <button
            type="button"
            onClick={() => setStage((prev) => (prev < 4 ? ((prev + 1) as 1 | 2 | 3 | 4) : prev))}
            disabled={!canAdvance}
            className="px-3 py-1.5 text-xs font-label text-on-primary bg-primary hover:bg-primary/90 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            Next
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSave}
            className="px-3 py-1.5 text-xs font-label text-on-primary bg-primary hover:bg-primary/90 transition-colors"
          >
            Save
          </button>
        )}
      </div>
    </div>
  );

  // ── Stage 1: Configure Auth ─────────────────────────────────────────────
  function renderStage1() {
    if (!connectorAuth || authMethods.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center py-8 text-center">
          <Icon name="info" size={24} className="text-on-surface-variant mb-2" />
          <p className="text-sm text-on-surface-variant">Configuration not available for this connector.</p>
        </div>
      );
    }

    return (
      <div className="space-y-4">
        {/* Select Existing Connection */}
        <div className="border border-outline-variant">
          <button type="button" onClick={() => setShowExistingConnections((v) => !v)} className="flex items-center justify-between w-full px-3 py-2 hover:bg-surface-container-high transition-colors">
            <span className="text-xs font-label uppercase tracking-widest text-on-surface-variant">Select Existing Connection</span>
            <div className="flex items-center gap-2">
              {dataSourcesLoading && (
                <Icon name="sync" size={14} className="text-on-surface-variant animate-spin" />
              )}
              <Icon name={showExistingConnections ? "expand_less" : "expand_more"} size={16} className="text-on-surface-variant" />
            </div>
          </button>
          {showExistingConnections && (
            <div className="border-t border-outline-variant">
              {dataSourcesLoading && matchingDataSources.length === 0 ? (
                <div className="flex items-center gap-2 px-3 py-2 justify-center">
                  <Icon name="sync" size={14} className="text-on-surface-variant animate-spin" />
                  <span className="text-xs text-on-surface-variant">Loading connections…</span>
                </div>
              ) : matchingDataSources.length === 0 ? (
                <p className="px-3 py-2 text-xs text-on-surface-variant">No existing connections found.</p>
              ) : (
                <div className="max-h-32 overflow-y-auto">
                  {matchingDataSources.map((ds) => (
                    <button key={ds.id} type="button" onClick={() => handleSelectExistingConnection(ds)} className="flex items-center gap-2 w-full px-3 py-2 hover:bg-surface-container-high transition-colors text-left">
                      <Icon name="link" size={14} className="text-primary shrink-0" />
                      <span className="text-sm text-on-surface truncate flex-1">{ds.name}</span>
                      <span className={`w-2 h-2 rounded-full shrink-0 ${ds.status === "healthy" ? "bg-green-500" : ds.status === "syncing" ? "bg-blue-500" : ds.status === "failed" ? "bg-red-500" : "bg-gray-400"}`} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex-1 h-px bg-outline-variant" />
          <span className="text-xs text-on-surface-variant font-label">or configure new</span>
          <div className="flex-1 h-px bg-outline-variant" />
        </div>

        {authMethods.length > 1 && (
          <div>
            <label className="block text-xs font-label uppercase tracking-widest text-on-surface-variant mb-1">Auth Method</label>
            <select value={selectedMethodId} onChange={(e) => { setSelectedMethodId(e.target.value); setAuthConfig({}); }} className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none">
              {authMethods.map((m) => (<option key={m.id} value={m.id}>{m.name}</option>))}
            </select>
            {activeMethod?.description && <p className="mt-1 text-xs text-on-surface-variant">{activeMethod.description}</p>}
          </div>
        )}

        {activeMethod && (
          <DynamicFormRenderer key={`${connectorId}-${selectedMethodId}`} ref={formRef} fields={activeMethod.fields} onSubmit={handleAuthFormChange} defaultValues={authConfig} />
        )}

        <div className="pt-2 space-y-2">
          <button type="button" onClick={handleTestConnection} disabled={testLoading || Object.keys(authConfig).length === 0} className="flex items-center gap-2 px-3 py-1.5 text-xs font-label border border-outline-variant text-on-surface hover:bg-surface-container-high disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
            {testLoading ? <Icon name="sync" size={14} className="animate-spin" /> : <Icon name="cable" size={14} />}
            <span>Test Connection</span>
          </button>
          {testResult && (
            <div className={`flex items-center gap-2 px-3 py-2 text-xs ${testResult.success ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}>
              <Icon name={testResult.success ? "check_circle" : "error"} size={14} />
              <span>{testResult.success ? `Connected (${testResult.latency_ms}ms)` : testResult.message}</span>
            </div>
          )}
          {testError && (
            <div className="flex items-center gap-2 px-3 py-2 text-xs bg-red-50 text-red-800">
              <Icon name="error" size={14} />
              <span>{testError}</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ── Stage 2: Discover Schemas ───────────────────────────────────────────
  function renderStage2() {
    if (fullMetadataLoading) {
      return (
        <div className="flex flex-col items-center justify-center py-8">
          <Icon name="sync" size={24} className="text-on-surface-variant animate-spin mb-2" />
          <p className="text-sm text-on-surface-variant">Discovering schemas…</p>
        </div>
      );
    }
    if (fullMetadataError) {
      return (
        <div className="flex flex-col items-center justify-center py-8 text-center space-y-2">
          <Icon name="error" size={24} className="text-error" />
          <p className="text-sm text-error">Failed to discover schemas</p>
          <p className="text-xs text-on-surface-variant">{fullMetadataError}</p>
          <button type="button" onClick={handleFetchMetadata} className="mt-2 px-3 py-1 text-xs font-label border border-outline-variant text-on-surface hover:bg-surface-container-high transition-colors">Retry</button>
        </div>
      );
    }
    if (schemaData.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center py-8 text-center">
          <Icon name="folder_off" size={24} className="text-on-surface-variant mb-2" />
          <p className="text-sm text-on-surface-variant">No schemas found.</p>
        </div>
      );
    }

    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-label uppercase tracking-widest text-on-surface-variant">Schema Browser</span>
          <span className="text-xs text-primary font-label">{selectedTables.length} table{selectedTables.length !== 1 ? "s" : ""} selected</span>
        </div>
        <div className="border border-outline-variant max-h-[400px] overflow-y-auto">
          {schemaData.map((schema) => (
            <div key={schema.name}>
              <button type="button" onClick={() => handleToggleSchema(schema.name)} className="flex items-center gap-2 w-full px-3 py-2 hover:bg-surface-container-high transition-colors">
                <Icon name={expandedSchemas.has(schema.name) ? "expand_more" : "chevron_right"} size={14} className="text-on-surface-variant" />
                <Icon name="folder" size={14} className="text-primary" />
                <span className="text-sm text-on-surface font-medium">{schema.name}</span>
                <span className="text-xs text-on-surface-variant ml-auto">{schema.tables.length} table{schema.tables.length !== 1 ? "s" : ""}</span>
              </button>
              {expandedSchemas.has(schema.name) && (
                <div className="pl-6">
                  {schema.tables.map((table) => {
                    const isChecked = selectedTables.includes(table.id);
                    return (
                      <label key={table.id} className="flex items-center gap-2 px-3 py-1.5 hover:bg-surface-container-high transition-colors cursor-pointer">
                        <input type="checkbox" checked={isChecked} onChange={() => handleToggleTable(table.id)} className="w-3.5 h-3.5 accent-primary" />
                        <Icon name="table_chart" size={14} className="text-on-surface-variant" />
                        <span className="text-sm text-on-surface truncate">{table.name}</span>
                        <span className="text-xs text-on-surface-variant ml-auto">{table.columns.length} col{table.columns.length !== 1 ? "s" : ""}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ── Stage 3: Target & Mapping ───────────────────────────────────────────
  function renderStage3() {
    return (
      <div className="space-y-4">
        {/* Source Tables (read-only summary) */}
        <div className="space-y-1">
          <label className="block text-xs font-label uppercase tracking-widest text-on-surface-variant">Source Tables</label>
          <div className="border border-outline-variant max-h-32 overflow-y-auto">
            {sourceColumnsFlat.length === 0 ? (
              <div className="px-3 py-3 text-center text-xs text-on-surface-variant">No source columns found.</div>
            ) : (
              (() => {
                const grouped = new Map<string, Array<{ name: string; type: string }>>();
                for (const col of sourceColumnsFlat) {
                  if (!grouped.has(col.tableName)) grouped.set(col.tableName, []);
                  grouped.get(col.tableName)!.push({ name: col.name, type: col.type });
                }
                return Array.from(grouped.entries()).map(([tName, cols]) => (
                  <div key={tName} className="border-b border-outline-variant/50 last:border-b-0">
                    <div className="flex items-center gap-2 px-3 py-2 bg-surface-container-high/50">
                      <Icon name="table_chart" size={14} className="text-primary" />
                      <span className="text-xs font-medium text-on-surface">{tName}</span>
                      <span className="text-[10px] text-on-surface-variant ml-auto">{cols.length} cols</span>
                    </div>
                  </div>
                ));
              })()
            )}
          </div>
        </div>

        {/* Target Database */}
        <div className="space-y-1">
          <label className="block text-xs font-label uppercase tracking-widest text-on-surface-variant">Target Database</label>
          <select
            value={targetDatabase}
            onChange={(e) => { setTargetDatabase(e.target.value); setTargetSchema(""); setTargetTable(""); setTargetTableName(""); setTargetColumns([]); setTableSaved(false); onFieldChange("targetDatabase", e.target.value); }}
            className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="">Select Database...</option>
            {targetDatabaseOptions.map((opt) => (<option key={opt.value} value={opt.value}>{opt.label}</option>))}
          </select>
        </div>

        {/* Target Schema */}
        <div className="space-y-1">
          <label className="block text-xs font-label uppercase tracking-widest text-on-surface-variant">Target Schema</label>
          <select
            value={targetSchema}
            onChange={(e) => { setTargetSchema(e.target.value); setTargetTable(""); setTargetTableName(""); setTargetColumns([]); setTableSaved(false); onFieldChange("targetSchema", e.target.value); }}
            className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="">Select Schema...</option>
            {targetSchemaOptions.map((opt) => (<option key={opt.value} value={opt.value}>{opt.label}</option>))}
          </select>
        </div>

        {/* Table Mode Toggle */}
        <div className="space-y-1">
          <label className="block text-xs font-label uppercase tracking-widest text-on-surface-variant">Target Table</label>
          <div className="flex rounded border border-gray-300 overflow-hidden">
            <button
              type="button"
              onClick={() => { setTargetTableMode("select-existing"); setTargetColumns([]); setTargetTableName(""); setTableSaved(false); onFieldChange("targetTableMode", "select-existing"); }}
              className={`flex-1 px-3 py-2 text-xs font-medium transition-colors ${targetTableMode === "select-existing" ? "bg-blue-600 text-white" : "bg-white text-gray-700 hover:bg-gray-50"}`}
            >
              Select Existing
            </button>
            <button
              type="button"
              onClick={() => { setTargetTableMode("create-new"); setTargetTable(""); setTargetColumns([]); setTableSaved(false); onFieldChange("targetTableMode", "create-new"); }}
              className={`flex-1 px-3 py-2 text-xs font-medium transition-colors ${targetTableMode === "create-new" ? "bg-blue-600 text-white" : "bg-white text-gray-700 hover:bg-gray-50"}`}
            >
              Create New
            </button>
            <button
              type="button"
              onClick={() => { setTargetTableMode("semantic-model"); setTargetTable(""); setTargetTableName(""); setTargetColumns([]); setTableSaved(false); onFieldChange("targetTableMode", "semantic-model"); onFieldChange("targetSemanticModelId", ""); }}
              className={`flex-1 px-3 py-2 text-xs font-medium transition-colors ${targetTableMode === "semantic-model" ? "bg-blue-600 text-white" : "bg-white text-gray-700 hover:bg-gray-50"}`}
            >
              Semantic Model
            </button>
          </div>
        </div>

        {/* Select Existing Table */}
        {targetTableMode === "select-existing" && (
          <div className="space-y-1">
            <select
              value={targetTable}
              onChange={(e) => handleSelectTargetTable(e.target.value)}
              className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="">Select Table...</option>
              {targetTableOptions.map((opt) => (<option key={opt.value} value={opt.value}>{opt.label}</option>))}
            </select>
          </div>
        )}

        {/* Select Semantic Model */}
        {targetTableMode === "semantic-model" && (
          <div className="space-y-1">
            <select
              value={targetSemanticModelId}
              onChange={(e) => {
                const id = e.target.value;
                setTargetSemanticModelId(id);
                onFieldChange("targetSemanticModelId", id);
                const model = semanticModels.find((m) => m.id === id);
                onFieldChange("targetSemanticModelName", model?.name ?? "");
              }}
              className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="">Select Semantic Model...</option>
              {semanticModels.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
          </div>
        )}

        {/* Create New Table */}
        {targetTableMode === "create-new" && (
          <div className="space-y-3">
            {/* Import Source Schema Button */}
            <button
              type="button"
              onClick={handleImportSourceSchema}
              disabled={sourceColumnsFlat.length === 0}
              className={`w-full flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium rounded border transition-colors ${
                sourceColumnsFlat.length === 0
                  ? "border-gray-200 text-gray-400 bg-gray-50 cursor-not-allowed"
                  : "border-green-300 text-green-700 bg-green-50 hover:bg-green-100"
              }`}
            >
              <Icon name="download" size={16} />
              Import Source Schema as Target Columns
            </button>

            {/* Table Name Input */}
            <div className="space-y-1">
              <label className="block text-xs font-medium text-gray-700">Table Name</label>
              <input
                type="text"
                value={targetTableName}
                onChange={(e) => { setTargetTableName(e.target.value); setTableSaved(false); onFieldChange("targetTableName", e.target.value); }}
                placeholder="Enter new table name"
                className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            {/* Create Table on Runtime Button */}
            {targetTableName.trim() && targetColumns.length > 0 && targetSchema && targetDatabase && (
              <div className="space-y-1">
                {tableSaved ? (
                  <div className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-green-700 bg-green-50 border border-green-200 rounded">
                    <Icon name="check_circle" size={14} />
                    Table created on runtime
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleCreateTableOnRuntime}
                      disabled={ddlExecuting}
                      className={`w-full flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium rounded border transition-colors ${
                        ddlExecuting ? "border-gray-200 text-gray-400 bg-gray-50 cursor-not-allowed" : "border-blue-300 text-blue-700 bg-blue-50 hover:bg-blue-100"
                      }`}
                    >
                      {ddlExecuting ? (
                        <><Icon name="hourglass_empty" size={16} className="animate-spin" />Creating table...</>
                      ) : (
                        <><Icon name="save" size={16} />Create Table on Runtime</>
                      )}
                    </button>
                    {ddlError && (
                      <div className="flex items-center gap-2 px-3 py-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded">
                        <Icon name="error" size={14} /><span>{ddlError}</span>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {/* Target Columns Preview */}
        {targetColumns.length > 0 && (
          <div className="space-y-1">
            <label className="block text-xs font-label uppercase tracking-widest text-on-surface-variant">Target Columns</label>
            <div className="border border-outline-variant max-h-40 overflow-y-auto">
              {targetColumns.map((col, idx) => (
                <div key={`${col.name}-${idx}`} className="flex items-center justify-between px-3 py-1.5 border-b border-outline-variant/50 last:border-b-0">
                  <span className="text-xs text-on-surface font-mono">{col.name}</span>
                  <span className="text-[10px] text-on-surface-variant font-mono">{col.type}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Map Columns Button */}
        <button
          type="button"
          onClick={handleMapColumns}
          disabled={sourceColumnsFlat.length === 0 || targetColumns.length === 0}
          className={`w-full flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium rounded border transition-colors ${
            sourceColumnsFlat.length === 0 || targetColumns.length === 0
              ? "border-gray-200 text-gray-400 bg-gray-50 cursor-not-allowed"
              : "border-blue-300 text-blue-700 bg-blue-50 hover:bg-blue-100"
          }`}
        >
          <Icon name="swap_horiz" size={16} />
          Map Columns
        </button>

        {/* Mapping Summary */}
        <div className="flex items-center justify-between px-3 py-2 bg-surface-container-high/50 border border-outline-variant rounded">
          <span className="text-xs font-medium text-on-surface-variant">Mapping Summary</span>
          <span className="text-xs text-on-surface">{mappedCount} column{mappedCount !== 1 ? "s" : ""} mapped</span>
        </div>
      </div>
    );
  }

  // ── Stage 4: Preview ────────────────────────────────────────────────────
  function renderStage4() {
    const selectedTableDetails: SchemaTable[] = [];
    for (const schema of schemaData) {
      for (const table of schema.tables) {
        if (selectedTables.includes(table.id)) {
          selectedTableDetails.push(table);
        }
      }
    }

    return (
      <div className="space-y-4">
        <div className="space-y-2">
          <h3 className="text-xs font-label uppercase tracking-widest text-on-surface-variant">Configuration Summary</h3>
          <div className="border border-outline-variant divide-y divide-outline-variant">
            <div className="flex items-center justify-between px-3 py-2">
              <span className="text-xs text-on-surface-variant">Connector</span>
              <span className="text-sm text-on-surface">{matchedConnector?.name ?? connectorId}</span>
            </div>
            <div className="flex items-center justify-between px-3 py-2">
              <span className="text-xs text-on-surface-variant">Auth Method</span>
              <span className="text-sm text-on-surface">{activeMethod?.name ?? "Existing Connection"}</span>
            </div>
            <div className="flex items-center justify-between px-3 py-2">
              <span className="text-xs text-on-surface-variant">Source Tables</span>
              <span className="text-sm text-primary font-medium">{selectedTables.length}</span>
            </div>
            {targetTable && (
              <div className="flex items-center justify-between px-3 py-2">
                <span className="text-xs text-on-surface-variant">Target Table</span>
                <span className="text-sm text-on-surface">{targetDatabase}.{targetSchema}.{targetTable}</span>
              </div>
            )}
            <div className="flex items-center justify-between px-3 py-2">
              <span className="text-xs text-on-surface-variant">Columns Mapped</span>
              <span className="text-sm text-primary font-medium">{mappedCount}</span>
            </div>
          </div>
        </div>

        {selectedTableDetails.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-xs font-label uppercase tracking-widest text-on-surface-variant">Selected Source Tables</h3>
            <div className="border border-outline-variant max-h-[300px] overflow-y-auto divide-y divide-outline-variant">
              {selectedTableDetails.map((table) => (
                <div key={table.id} className="px-3 py-2">
                  <div className="flex items-center gap-2 mb-1">
                    <Icon name="table_chart" size={14} className="text-primary" />
                    <span className="text-sm text-on-surface font-medium">{table.name}</span>
                    <span className="text-xs text-on-surface-variant ml-auto">{table.columns.length} column{table.columns.length !== 1 ? "s" : ""}</span>
                  </div>
                  <div className="flex flex-wrap gap-1 pl-5">
                    {table.columns.map((col) => (
                      <span key={col.id} className="inline-flex items-center gap-1 px-1.5 py-0.5 text-xs font-mono bg-surface-container-high text-on-surface-variant">
                        {col.name}
                        <span className="text-on-surface-variant/60">{col.type}</span>
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }
}
