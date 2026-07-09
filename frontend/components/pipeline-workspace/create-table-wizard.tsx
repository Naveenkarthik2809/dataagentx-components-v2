"use client";

import React, { useState, useMemo, useCallback, useEffect } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { usePipelineComponentsStore } from "@/stores/pipeline-components-store";
import { useFileSyncStore } from "@/stores/file-sync-store";
import { useSchemaDiscoveryStore } from "@/stores/schema-discovery-store";
import { apiClient } from "@/lib/api/client";
import { ColumnEditorModal } from "./column-editor-modal";
import { CreateMaskingPolicyModal } from "./create-masking-policy-modal";
import { MaskingPolicyManagerModal } from "./masking-policy-manager-modal";
import { fetchMaskingPolicies, type MaskingPolicyInfo } from "@/lib/api/masking-policies";
import { fetchDataTypes } from "@/lib/api/data-types";
import { mockSchemaTree } from "./source-config-wizard";
import { WorkspaceModal, ModalCancelButton, ModalPrimaryButton } from "./workspace-modal";
import type { ColumnDef } from "@/lib/pipeline-workspace/types";

// ── Types ───────────────────────────────────────────────────────────────────

export interface CreateTableWizardProps {
  nodeId: string;
  currentConfig: Record<string, unknown>;
  onFieldChange: (fieldName: string, value: unknown) => void;
}

interface WizardStage {
  id: 1 | 2;
  label: string;
  icon: string;
}

// ── Constants ───────────────────────────────────────────────────────────────

const STAGES: WizardStage[] = [
  { id: 1, label: "Table Configuration", icon: "table_chart" },
];

const TABLE_TYPE_OPTIONS = [
  { label: "Permanent", value: "permanent" },
  { label: "Temporary", value: "temporary" },
  { label: "Transient", value: "transient" },
];

// ── Component ───────────────────────────────────────────────────────────────

export function CreateTableWizard({
  nodeId,
  currentConfig,
  onFieldChange,
}: CreateTableWizardProps) {
  const runtimeEnvironment = useWorkspaceStore((s) => s.runtimeEnvironment);
  const deselectAll = useWorkspaceStore((s) => s.deselectAll);
  const setComponent = usePipelineComponentsStore((s) => s.setComponent);
  const [isSaving, setIsSaving] = useState(false);
  const [isCreatingOnRuntime, setIsCreatingOnRuntime] = useState(false);
  const [runtimeSuccess, setRuntimeSuccess] = useState<string | null>(null);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const setColumnMapperOpen = useWorkspaceStore((s) => s.setColumnMapperOpen);
  const connections = useWorkspaceStore((s) => s.connections);
  const nodes = useWorkspaceStore((s) => s.nodes);

  // ── Schema Discovery Store (real API) ───────────────────────────────────────

  const schemaTree = useSchemaDiscoveryStore((s) => s.schemaTree);
  const schemaColumns = useSchemaDiscoveryStore((s) => s.columns);
  const schemaLoading = useSchemaDiscoveryStore((s) => s.loading);
  const columnsLoading = useSchemaDiscoveryStore((s) => s.columnsLoading);
  const fetchSchemaTree = useSchemaDiscoveryStore((s) => s.fetchSchemaTree);
  const fetchTableColumns = useSchemaDiscoveryStore((s) => s.fetchTableColumns);

  // Resolve the pipeline's system runtime ID
  const currentPipelineId = usePipelineBuilderStore((s) => s.currentPipelineId);
  const pipelines = usePipelineBuilderStore((s) => s.pipelines);

  const discoveryContext = useMemo(() => {
    const currentPipeline = pipelines.find((p) => p.id === currentPipelineId);
    const systemRuntimeId = currentPipeline?.systemRuntimeId;
    if (systemRuntimeId) return { runtimeId: systemRuntimeId };
    return {};
  }, [pipelines, currentPipelineId]);

  // Fetch schema tree on mount
  useEffect(() => {
    if (discoveryContext.runtimeId) {
      fetchSchemaTree(discoveryContext);
    }
  }, [fetchSchemaTree, discoveryContext]);

  // ── Local state ─────────────────────────────────────────────────────────────

  const [currentStage, setCurrentStage] = useState<1 | 2>(
    (currentConfig.createTableWizardStage as 1 | 2) ?? 1,
  );
  const [showSourceTablePicker, setShowSourceTablePicker] = useState(false);
  const [pickerSelectedTables, setPickerSelectedTables] = useState<string[]>([]);
  const [columnModalOpen, setColumnModalOpen] = useState(false);
  const [pkPickerOpen, setPkPickerOpen] = useState(false);
  const [ckPickerOpen, setCkPickerOpen] = useState(false);
  const [maskingPolicies, setMaskingPolicies] = useState<Array<{ name: string }>>([]);
  const [maskingPoliciesLoading, setMaskingPoliciesLoading] = useState(false);
  const [maskingPoliciesError, setMaskingPoliciesError] = useState<string | null>(null);
  const [createPolicyModalOpen, setCreatePolicyModalOpen] = useState(false);
  const [policyManagerOpen, setPolicyManagerOpen] = useState(false);
  const [availableDataTypes, setAvailableDataTypes] = useState<string[]>([]);

  const createTableMode = (currentConfig.createTableMode as "select-existing" | "create-new") ?? "create-new";
  const columns = (currentConfig.createTableColumns as ColumnDef[]) ?? [];
  const schema = (currentConfig.schema as string) ?? "";
  const database = (currentConfig.database as string) ?? "";
  const tableName = (currentConfig.tableName as string) ?? "";
  const tableType = (currentConfig.tableType as string) ?? "permanent";
  const ddlCollation = (currentConfig.ddlCollation as string) ?? "";
  const primaryKeys = (currentConfig.primaryKeys as string) ?? "";
  const clusteringKeys = (currentConfig.clusteringKeys as string) ?? "";
  const dataRetention = (currentConfig.dataRetention as string) ?? "";
  const tableComment = (currentConfig.comment as string) ?? "";
  const ifNotExists = (currentConfig.ifNotExists as boolean) ?? true;

  // Fetch masking policies from runtime
  useEffect(() => {
    if (discoveryContext.runtimeId) {
      setMaskingPoliciesLoading(true);
      setMaskingPoliciesError(null);
      fetchMaskingPolicies(discoveryContext.runtimeId, database || undefined, schema || undefined)
        .then((policies) => {
          setMaskingPolicies(policies.map((p) => ({ name: p.name })));
          setMaskingPoliciesLoading(false);
        })
        .catch((err) => {
          setMaskingPolicies([]);
          setMaskingPoliciesError(err?.message || "Failed to load masking policies");
          setMaskingPoliciesLoading(false);
        });
    }
  }, [discoveryContext.runtimeId, database, schema]);

  // Fetch supported data types from runtime
  useEffect(() => {
    if (discoveryContext.runtimeId) {
      fetchDataTypes(discoveryContext.runtimeId).then(setAvailableDataTypes);
    }
  }, [discoveryContext.runtimeId]);

  // Derive mapped count from workspace store column mappings
  const columnMappings = useWorkspaceStore((s) => s.columnMappings);
  const mappedCount = useMemo(
    () => columnMappings.filter((m) => m.mapped).length,
    [columnMappings],
  );

  // ── Upstream source-table detection ─────────────────────────────────────────

  const upstreamSourceNodes = useMemo(() => {
    const upstreamIds = connections
      .filter((c) => c.targetNodeId === nodeId)
      .map((c) => c.sourceNodeId);
    return nodes.filter(
      (n) =>
        upstreamIds.includes(n.id) &&
        (n.type === "source-table" || n.type === "source") &&
        (n.config.wizardCompleted === true ||
         (n.config.selectedTables as string[] | undefined)?.length),
    );
  }, [connections, nodes, nodeId]);

  const hasUpstreamSource = upstreamSourceNodes.length > 0 && createTableMode === "create-new";

  // Fetch columns for upstream source tables if not in cache
  useEffect(() => {
    for (const sourceNode of upstreamSourceNodes) {
      const nodeColumns = (sourceNode.config.columns as Array<{ name: string; type: string }> | undefined) ?? [];
      if (nodeColumns.length > 0) continue; // Already has columns in config

      const tName = (sourceNode.config.table as string) ?? "";
      const sName = (sourceNode.config.schema as string) ?? "";
      const dbName = (sourceNode.config.database as string) ?? "";

      if (tName && sName && dbName && discoveryContext.runtimeId) {
        const cacheKey = `${dbName}.${sName}.${tName}`;
        if (!schemaColumns[cacheKey]) {
          fetchTableColumns(dbName, sName, tName, discoveryContext);
        }
      }
    }
  }, [upstreamSourceNodes, discoveryContext, schemaColumns, fetchTableColumns]);

  // Get all source tables from upstream source nodes for the picker
  const availableSourceTables = useMemo(() => {
    const tables: Array<{ tableId: string; tableName: string; sourceNodeId: string }> = [];
    for (const sourceNode of upstreamSourceNodes) {
      const selectedTableIds = (sourceNode.config.selectedTables as string[] | undefined) ?? [];
      // Look up table names from the mockSchemaTree
      for (const db of mockSchemaTree) {
        for (const schema of db.schemas) {
          for (const table of schema.tables) {
            if (selectedTableIds.includes(table.id)) {
              tables.push({
                tableId: table.id,
                tableName: table.name,
                sourceNodeId: sourceNode.id,
              });
            }
          }
        }
      }
    }
    return tables;
  }, [upstreamSourceNodes]);

  // Import handler: extract columns from source tables and populate
  const importColumnsFromTables = useCallback(
    (tableIds: string[], sourceNodeId: string) => {
      const importedColumns: ColumnDef[] = [];

      // Find the source node to get its selectedColumns config
      const sourceNode = upstreamSourceNodes.find((n) => n.id === sourceNodeId);
      const selectedColumnsMap =
        (sourceNode?.config.selectedColumns as Record<string, string[]> | undefined) ?? {};

      for (const db of mockSchemaTree) {
        for (const schema of db.schemas) {
          for (const table of schema.tables) {
            if (tableIds.includes(table.id)) {
              // Get selected column IDs for this table
              const selectedColIds = selectedColumnsMap[table.id] ?? table.columns.map((c) => c.id);
              // Only import columns that were selected in the source node
              const columnsToImport = table.columns.filter((c) =>
                selectedColIds.includes(c.id),
              );
              for (const col of columnsToImport) {
                importedColumns.push({
                  name: col.name,
                  type: col.type,
                  nullable: true,
                  isPii: false,
                  selected: true,
                });
              }
            }
          }
        }
      }

      onFieldChange("createTableColumns", importedColumns);
      onFieldChange("importedFromSource", true);
      onFieldChange("sourceNodeId", sourceNodeId);
      setShowSourceTablePicker(false);
    },
    [upstreamSourceNodes, onFieldChange],
  );

  const handleImportSourceSchema = useCallback(() => {
    if (availableSourceTables.length > 1) {
      // Show picker for multiple tables
      setPickerSelectedTables(availableSourceTables.map((t) => t.tableId));
      setShowSourceTablePicker(true);
      return;
    }

    // Single table — import directly
    if (availableSourceTables.length === 1) {
      importColumnsFromTables(
        [availableSourceTables[0].tableId],
        upstreamSourceNodes[0].id,
      );
    }
  }, [availableSourceTables, upstreamSourceNodes, importColumnsFromTables]);

  const handlePickerConfirm = useCallback(() => {
    if (pickerSelectedTables.length === 0) return;
    // Use the first upstream source node's ID as the reference
    const sourceNodeId = upstreamSourceNodes[0]?.id ?? "";
    importColumnsFromTables(pickerSelectedTables, sourceNodeId);
  }, [pickerSelectedTables, upstreamSourceNodes, importColumnsFromTables]);

  const handlePickerToggleTable = useCallback((tableId: string) => {
    setPickerSelectedTables((prev) =>
      prev.includes(tableId)
        ? prev.filter((id) => id !== tableId)
        : [...prev, tableId],
    );
  }, []);

  // ── Runtime data (from schema discovery API) ─────────────────────────────────

  // Auto-set database from the first available database in the schema tree
  const effectiveDatabase = useMemo(() => {
    if (database) {
      const exists = schemaTree.some((d) => d.name === database);
      if (exists) return database;
    }
    return schemaTree.length > 0 ? schemaTree[0].name : "";
  }, [database, schemaTree]);

  // Get database options from live schema tree
  const databaseOptions = useMemo(() => {
    return schemaTree.map((d) => ({ label: d.name, value: d.name }));
  }, [schemaTree]);

  // Get schemas from live schema tree for the selected database
  const schemaOptions = useMemo(() => {
    const db = schemaTree.find((d) => d.name === effectiveDatabase);
    if (!db) return [];
    return db.schemas.map((s) => ({ label: s.name, value: s.name }));
  }, [schemaTree, effectiveDatabase]);

  // Get tables from live schema tree filtered by database + schema, merged with userCreatedTables
  const userCreatedTables = useWorkspaceStore((s) => s.userCreatedTables);

  const tableOptions = useMemo(() => {
    if (!effectiveDatabase || !schema) return [];
    const db = schemaTree.find((d) => d.name === effectiveDatabase);
    const schemaNode = db?.schemas.find((s) => s.name === schema);
    const liveTables = (schemaNode?.tables ?? []).map((t) => ({ label: t.name, value: t.name }));
    // Merge user-created tables for this database+schema
    const userTables = userCreatedTables
      .filter((t) => t.database === effectiveDatabase && t.schema === schema)
      .map((t) => ({ label: t.tableName, value: t.tableName }));
    const allValues = new Set(liveTables.map((t) => t.value));
    const merged = [...liveTables];
    for (const ut of userTables) {
      if (!allValues.has(ut.value)) {
        merged.push(ut);
      }
    }
    return merged;
  }, [schemaTree, effectiveDatabase, schema, userCreatedTables]);

  // Auto-set database on mount if not already set
  const [dbInitialized, setDbInitialized] = useState(!!database);
  useEffect(() => {
    if (!dbInitialized && !database && effectiveDatabase) {
      onFieldChange("database", effectiveDatabase);
      setDbInitialized(true);
    }
  }, [dbInitialized, database, effectiveDatabase, onFieldChange]);

  // ── Handlers ────────────────────────────────────────────────────────────────

  const handleModeChange = useCallback(
    (mode: "select-existing" | "create-new") => {
      onFieldChange("createTableMode", mode);
      // Reset columns when switching modes
      onFieldChange("createTableColumns", []);
    },
    [onFieldChange],
  );

  const handleTableSelect = useCallback(
    (selectedTable: string) => {
      onFieldChange("tableName", selectedTable);
      // Fetch real columns from the runtime via schema discovery API
      if (effectiveDatabase && schema && selectedTable) {
        fetchTableColumns(effectiveDatabase, schema, selectedTable, discoveryContext);
      }
    },
    [effectiveDatabase, schema, fetchTableColumns, discoveryContext, onFieldChange],
  );

  // Sync fetched columns into node config when they arrive (once per table selection)
  const [columnsSyncedFor, setColumnsSyncedFor] = useState<string>("");
  useEffect(() => {
    if (createTableMode !== "select-existing" || !effectiveDatabase || !schema || !tableName) return;
    const key = `${effectiveDatabase}.${schema}.${tableName}`;
    // Only sync once per table
    if (columnsSyncedFor === key) return;
    const fetchedCols = schemaColumns[key];
    if (fetchedCols && fetchedCols.length > 0) {
      const columnDefs: ColumnDef[] = fetchedCols.map((col) => ({
        name: col.name,
        type: col.data_type,
        nullable: col.nullable ?? true,
        isPii: false,
        selected: true,
      }));
      onFieldChange("createTableColumns", columnDefs);
      setColumnsSyncedFor(key);
    }
  }, [schemaColumns, effectiveDatabase, schema, tableName, createTableMode, onFieldChange, columnsSyncedFor]);


  // Source tables with columns from upstream source node(s)
  const sourceTablesWithColumns = useMemo(() => {
    const result: Array<{ tableName: string; columns: Array<{ name: string; type: string }> }> = [];
    for (const sourceNode of upstreamSourceNodes) {
      const selectedTables = (sourceNode.config.selectedTables as string[] | undefined) ?? [];
      const nodeColumns = (sourceNode.config.columns as Array<{ name: string; type: string }> | undefined) ?? [];
      const tableName = (sourceNode.config.table as string) ?? "";
      const schemaName = (sourceNode.config.schema as string) ?? "";

      // The source wizard stores columns directly on the node config
      if (nodeColumns.length > 0) {
        const displayName = tableName || sourceNode.label;
        result.push({
          tableName: displayName,
          columns: nodeColumns.map((c) => ({ name: c.name, type: c.type })),
        });
      } else if (tableName && schemaName) {
        // Columns not stored on node, but we know the table — try schema discovery cache
        const dbName = (sourceNode.config.database as string) ?? "";
        const cacheKey = `${dbName}.${schemaName}.${tableName}`;
        const cachedCols = schemaColumns[cacheKey];
        if (cachedCols && cachedCols.length > 0) {
          result.push({
            tableName: tableName,
            columns: cachedCols.map((c) => ({ name: c.name, type: c.data_type })),
          });
        } else {
          // No cached columns — show table with empty columns
          result.push({ tableName: tableName, columns: [] });
        }
      } else if (selectedTables.length > 0) {
        // Has selected table IDs but no resolved table name/columns
        for (const tableId of selectedTables) {
          // tableId format is "schema.table_name" — try to resolve from cache
          const parts = tableId.split(".");
          if (parts.length === 2) {
            const [sName, tName] = parts;
            // Try all databases in the schema tree
            for (const db of schemaTree) {
              const cacheKey = `${db.name}.${sName}.${tName}`;
              const cachedCols = schemaColumns[cacheKey];
              if (cachedCols && cachedCols.length > 0) {
                result.push({
                  tableName: tName,
                  columns: cachedCols.map((c) => ({ name: c.name, type: c.data_type })),
                });
                break;
              }
            }
            // If not found in cache, still show the table
            if (!result.find((r) => r.tableName === tName)) {
              result.push({ tableName: tName, columns: [] });
            }
          } else {
            result.push({ tableName: tableId, columns: [] });
          }
        }
      }
    }
    return result;
  }, [upstreamSourceNodes, schemaColumns, schemaTree]);

  const handleMapColumns = useCallback(() => {
    // Source columns = all columns from upstream source tables
    const sourceColumns: Array<{ name: string; type: string }> = [];
    for (const table of sourceTablesWithColumns) {
      for (const col of table.columns) {
        sourceColumns.push({ name: `${table.tableName}.${col.name}`, type: col.type });
      }
    }

    // Target columns = this node's columns (from Stage 1)
    // Build mappings: source → target
    const newMappings = sourceColumns.map((srcCol) => {
      const existing = useWorkspaceStore.getState().columnMappings.find(
        (m) => m.sourceColumn === srcCol.name,
      );
      // Try to auto-match by column name (without table prefix)
      const srcColName = srcCol.name.split(".").pop() ?? srcCol.name;
      const matchedTarget = columns.find(
        (c) => c.name.toLowerCase() === srcColName.toLowerCase(),
      );
      return {
        sourceColumn: srcCol.name,
        sourceType: srcCol.type,
        destinationColumn: existing?.destinationColumn ?? matchedTarget?.name ?? "",
        destinationType: existing?.destinationType ?? matchedTarget?.type ?? "",
        mapped: existing?.mapped ?? false,
      };
    });
    useWorkspaceStore.getState().setColumnMappings(newMappings);
    // Pass target columns (this node's columns) as destination options
    const destinations = columns.map((c) => ({ name: c.name, type: c.type }));
    setColumnMapperOpen(true, destinations);
  }, [sourceTablesWithColumns, columns, setColumnMapperOpen]);

  const handleSave = useCallback(async () => {
    setIsSaving(true);
    const currentMappings = useWorkspaceStore.getState().columnMappings;
    const finalConfig: Record<string, unknown> = {
      ...currentConfig,
      createTableWizardStage: currentStage,
      columnMappings: currentMappings.filter((m) => m.mapped),
      mappedColumnCount: currentMappings.filter((m) => m.mapped).length,
      nodeConfigured: true,
    };

    // Persist all config fields at once
    onFieldChange("createTableWizardStage", currentStage);
    onFieldChange("columnMappings", finalConfig.columnMappings);
    onFieldChange("mappedColumnCount", finalConfig.mappedColumnCount);
    onFieldChange("nodeConfigured", true);

    // Generate SQL from backend and push it into both the component store and the file editor
    if (currentPipelineId) {
      try {
        const { generatedCode: _drop, ...cleanConfig } = finalConfig as Record<string, unknown> & { generatedCode?: unknown };
        const res = await apiClient.post<{ sql?: string; snowsql?: string; python?: string; yaml?: string; json?: string }>("/code-generation/generate", {
          node_type: "ddl:create-table",
          node_label: "Create Table",
          config: cleanConfig,
        });
        const sql = ((res.data?.sql || res.data?.snowsql) ?? "").trim();
        if (sql && !sql.includes("{{")) {
          const languageMap = {
            sql,
            snowsql: res.data?.snowsql ?? sql,
            python: res.data?.python ?? "",
            yaml: res.data?.yaml ?? "",
            json: res.data?.json ?? "",
          };
          // Update component store (persisted on next batch sync)
          setComponent(nodeId, { code: sql, config: finalConfig, nodeType: "ddl:create-table" }, currentPipelineId);
          // Update file editor immediately
          const { tabs } = usePipelineBuilderStore.getState();
          const activeTab = tabs.find((t) => t.isActive);
          if (activeTab) {
            const { selectedCodeLanguage } = useWorkspaceStore.getState();
            const content = languageMap[selectedCodeLanguage as keyof typeof languageMap] ?? sql;
            useFileSyncStore.getState().updateNodeFileContent(activeTab.id, nodeId, content, languageMap);
          }
          useWorkspaceStore.getState().updateNodeConfig(nodeId, { generatedCode: languageMap });
        } else {
          setComponent(nodeId, { config: finalConfig, nodeType: "ddl:create-table" }, currentPipelineId);
        }
      } catch {
        setComponent(nodeId, { config: finalConfig, nodeType: "ddl:create-table" }, currentPipelineId);
      } finally {
        setIsSaving(false);
      }
    } else {
      setIsSaving(false);
    }

    deselectAll();
  }, [onFieldChange, currentStage, deselectAll, currentConfig, nodeId, currentPipelineId, setComponent]);

  // ── Create Table on Runtime ─────────────────────────────────────────────────

  const tableSavedToSchema = !!(currentConfig.tableSavedToSchema);

  const canCreateOnRuntime = !!(
    discoveryContext.runtimeId &&
    database &&
    schema &&
    tableName &&
    columns.length > 0
  );

  const handleCreateOnRuntime = useCallback(async () => {
    if (!canCreateOnRuntime) return;
    setIsCreatingOnRuntime(true);
    setRuntimeSuccess(null);
    setRuntimeError(null);

    const createTable = useSchemaDiscoveryStore.getState().createTable;
    const result = await createTable(
      {
        database,
        schema,
        tableName,
        columns: columns.map((col) => ({
          name: col.name,
          data_type: col.type,
          nullable: col.nullable !== false,
          default: col.defaultValue ?? null,
          ...(col.masking_policy ? { masking_policy: col.masking_policy } : {}),
        })),
        tableType: tableType || "permanent",
        ifNotExists,
        ...(primaryKeys ? { primaryKeys } : {}),
        ...(clusteringKeys ? { clusteringKeys } : {}),
        ...(dataRetention ? { dataRetention: Number(dataRetention) } : {}),
        ...(tableComment ? { comment: tableComment } : {}),
      },
      discoveryContext,
    );

    setIsCreatingOnRuntime(false);

    if (result.success) {
      onFieldChange("tableSavedToSchema", true);
      setRuntimeSuccess(result.sql || "Table created successfully");
      // Refresh schema tree to reflect new table
      fetchSchemaTree(discoveryContext);
    } else {
      onFieldChange("ddlRuntimeError", result.error || "Failed to create table");
      setRuntimeError(result.error || "Failed to create table on runtime");
    }
  }, [canCreateOnRuntime, database, schema, tableName, columns, tableType, ifNotExists, primaryKeys, clusteringKeys, dataRetention, tableComment, discoveryContext, onFieldChange, fetchSchemaTree]);

  // ── Stage 1 Render ──────────────────────────────────────────────────────────

  const renderStage1 = () => (
    <div className="space-y-4">
      {/* Database select */}
      <div className="space-y-1">
        <label className="block text-xs font-medium text-gray-700">
          Database<span className="ml-0.5 text-red-500">*</span>
        </label>
        <select
          value={effectiveDatabase}
          onChange={(e) => {
            onFieldChange("database", e.target.value);
            onFieldChange("schema", "");
            onFieldChange("tableName", "");
            onFieldChange("createTableColumns", []);
            onFieldChange("primaryKeys", "");
            onFieldChange("clusteringKeys", "");
            onFieldChange("maskingPolicy", "");
            onFieldChange("comment", "");
            onFieldChange("dataRetention", "");
          }}
          disabled={schemaLoading}
          className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50"
        >
          {schemaLoading ? (
            <option value="">Loading databases...</option>
          ) : (
            <option value="">Select Database...</option>
          )}
          {databaseOptions.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {/* Schema select */}
      <div className="space-y-1">
        <label className="block text-xs font-medium text-gray-700">
          Schema<span className="ml-0.5 text-red-500">*</span>
        </label>
        <select
          value={schema}
          onChange={(e) => {
            onFieldChange("schema", e.target.value);
            onFieldChange("tableName", "");
            onFieldChange("createTableColumns", []);
            onFieldChange("primaryKeys", "");
            onFieldChange("clusteringKeys", "");
            onFieldChange("maskingPolicy", "");
            onFieldChange("comment", "");
            onFieldChange("dataRetention", "");
          }}
          className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        >
          <option value="">Select Schema...</option>
          {schemaOptions.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {/* Table Name Input */}
      <div className="space-y-1">
        <label className="block text-xs font-medium text-gray-700">Table Name</label>
        <input
          type="text"
          value={tableName}
          onChange={(e) => onFieldChange("tableName", e.target.value)}
          placeholder="Enter new table name"
          className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
      </div>

      {/* Columns Section */}
      <div className="space-y-1">
        <label className="block text-xs font-medium text-gray-700">Columns</label>

        {/* Import Source Schema Button */}
        {hasUpstreamSource && (
          <div className="mb-2">
            <button
              type="button"
              onClick={handleImportSourceSchema}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium rounded border border-[#34c759]/30 text-[#34c759] bg-[#34c759]/10 hover:bg-[#34c759]/20 transition-colors"
            >
              <Icon name="download" size={16} />
              Import Source Schema
            </button>
          </div>
        )}

        {/* Source Table Picker (shown when multiple source tables exist) */}
        {showSourceTablePicker && (
          <div className="mb-2 border border-gray-200 rounded p-3 space-y-2 bg-gray-50">
            <div className="text-xs font-medium text-gray-700">
              Select tables to import columns from:
            </div>
            <div className="space-y-1">
              {availableSourceTables.map((t) => (
                <label
                  key={t.tableId}
                  className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-white cursor-pointer transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={pickerSelectedTables.includes(t.tableId)}
                    onChange={() => handlePickerToggleTable(t.tableId)}
                    className="h-3.5 w-3.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  <Icon name="table_chart" size={14} className="text-blue-500" />
                  <span className="text-sm text-gray-700">{t.tableName}</span>
                </label>
              ))}
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handlePickerConfirm}
                disabled={pickerSelectedTables.length === 0}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                  pickerSelectedTables.length === 0
                    ? "bg-gray-200 text-gray-400 cursor-not-allowed"
                    : "bg-blue-600 text-white hover:bg-blue-700"
                }`}
              >
                Import Selected
              </button>
              <button
                type="button"
                onClick={() => setShowSourceTablePicker(false)}
                className="px-3 py-1.5 text-xs font-medium text-gray-600 border border-gray-300 rounded hover:bg-white transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Column summary + open modal button */}
        <div className="flex items-center justify-between px-3 py-2 bg-gray-50 border border-gray-200 rounded">
          <span className="text-xs text-gray-600">
            {columns.length === 0
              ? "No columns defined"
              : `${columns.length} column${columns.length !== 1 ? "s" : ""} selected`}
          </span>
          <button
            type="button"
            onClick={() => setColumnModalOpen(true)}
            className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700 font-medium"
          >
            <Icon name="settings" size={14} />
            {columns.length === 0 ? "Add Columns" : "Edit Columns"}
          </button>
        </div>
        {columns.length > 0 && (
          <div className="text-[10px] text-gray-400 px-1 truncate">
            {columns.map((c) => c.name).join(", ")}
          </div>
        )}
      </div>

      {/* Column Editor Modal */}
      <ColumnEditorModal
        open={columnModalOpen}
        columns={columns}
        onSave={(updated) => {
          onFieldChange("createTableColumns", updated);
          // Reset column-dependent fields to defaults when columns change
          onFieldChange("primaryKeys", "");
          onFieldChange("clusteringKeys", "");
          onFieldChange("maskingPolicy", "");
          onFieldChange("comment", "");
        }}
        onClose={() => setColumnModalOpen(false)}
        maskingPolicies={maskingPolicies}
        onCreatePolicy={() => setCreatePolicyModalOpen(true)}
        availableDataTypes={availableDataTypes}
      />

      {/* Create Masking Policy Modal */}
      <CreateMaskingPolicyModal
        open={createPolicyModalOpen}
        onClose={() => setCreatePolicyModalOpen(false)}
        database={database}
        schema={schema}
        runtimeId={discoveryContext.runtimeId}
        onCreated={(newPolicyName) => {
          // Add new policy to the list and refresh
          setMaskingPolicies((prev) => [...prev, { name: newPolicyName }]);
        }}
      />


      {/* Table Type */}
      <div className="space-y-1">
        <label className="block text-xs font-medium text-gray-700">Table Type</label>
        <select
          value={tableType}
          onChange={(e) => {
            const newType = e.target.value;
            onFieldChange("tableType", newType);
            // Transient/temporary tables only support 0 or 1 days retention
            if (newType !== "permanent" && dataRetention && Number(dataRetention) > 1) {
              onFieldChange("dataRetention", "1");
            }
          }}
          className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        >
          {TABLE_TYPE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {/* DDL Collation */}
      <div className="space-y-1">
        <label className="block text-xs font-medium text-gray-700">
          Default DDL Collation
        </label>
        <input
          type="text"
          value={ddlCollation}
          onChange={(e) => onFieldChange("ddlCollation", e.target.value)}
          placeholder="e.g. utf8_general_ci"
          className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
      </div>

      {/* Primary Keys — single-select modal */}
      <div className="space-y-1">
        <label className="block text-xs font-medium text-gray-700">Primary Keys</label>
        <div className="relative">
          <input
            type="text"
            value={primaryKeys}
            readOnly
            placeholder={columns.length > 0 ? "Click ⚙ to select" : "Define columns first"}
            className="w-full rounded border border-gray-300 bg-white px-3 py-2 pr-8 text-sm text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none cursor-pointer"
            onClick={() => columns.length > 0 && setPkPickerOpen(true)}
          />
          <button
            type="button"
            disabled={columns.length === 0}
            onClick={() => setPkPickerOpen(true)}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-blue-600 disabled:opacity-30 transition-colors"
          >
            <Icon name="settings" size={14} />
          </button>
        </div>
      </div>

      {/* Clustering Keys — multi-select modal */}
      <div className="space-y-1">
        <label className="block text-xs font-medium text-gray-700">Clustering Keys</label>
        <div className="relative">
          <input
            type="text"
            value={clusteringKeys}
            readOnly
            placeholder={columns.length > 0 ? "Click ⚙ to select" : "Define columns first"}
            className="w-full rounded border border-gray-300 bg-white px-3 py-2 pr-8 text-sm text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none cursor-pointer"
            onClick={() => columns.length > 0 && setCkPickerOpen(true)}
          />
          <button
            type="button"
            disabled={columns.length === 0}
            onClick={() => setCkPickerOpen(true)}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-blue-600 disabled:opacity-30 transition-colors"
          >
            <Icon name="settings" size={14} />
          </button>
        </div>
      </div>

      {/* Primary Key picker — single-select (radio) */}
      <WorkspaceModal
        open={pkPickerOpen}
        onClose={() => setPkPickerOpen(false)}
        title="Select Primary Key"
        icon="key"
        iconColor="text-primary"
        maxWidth="max-w-md"
        footer={
          <>
            <ModalCancelButton onClick={() => setPkPickerOpen(false)} />
            <ModalPrimaryButton onClick={() => setPkPickerOpen(false)}>Apply</ModalPrimaryButton>
          </>
        }
      >
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-1">
          <p className="text-xs text-gray-500 mb-3">Select one column as the primary key.</p>
          {columns.map((col) => {
            const isSelected = primaryKeys.trim() === col.name;
            return (
              <label
                key={col.name}
                className="flex items-center gap-3 px-2 py-2 hover:bg-surface-container-low rounded cursor-pointer"
              >
                <input
                  type="radio"
                  name="primary-key"
                  checked={isSelected}
                  onChange={() => onFieldChange("primaryKeys", col.name)}
                  className="w-4 h-4 accent-primary shrink-0"
                />
                <span className="text-sm text-on-surface flex-1">{col.name}</span>
                <span className="text-xs text-on-surface-variant font-mono shrink-0">{col.type}</span>
              </label>
            );
          })}
        </div>
      </WorkspaceModal>

      {/* Clustering Keys picker — multi-select (checkboxes) */}
      <WorkspaceModal
        open={ckPickerOpen}
        onClose={() => setCkPickerOpen(false)}
        title="Select Clustering Keys"
        icon="sort"
        iconColor="text-primary"
        maxWidth="max-w-md"
        footer={
          <>
            <ModalCancelButton onClick={() => setCkPickerOpen(false)} />
            <ModalPrimaryButton onClick={() => setCkPickerOpen(false)}>Apply</ModalPrimaryButton>
          </>
        }
      >
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-1">
          {/* Select all / deselect all */}
          <div className="flex items-center gap-3 pb-2 border-b border-gray-100 mb-2">
            <input
              type="checkbox"
              id="ck-select-all"
              checked={
                clusteringKeys.split(",").map((s) => s.trim()).filter(Boolean).length === columns.length
              }
              onChange={(e) => {
                onFieldChange("clusteringKeys", e.target.checked ? columns.map((c) => c.name).join(", ") : "");
              }}
              className="w-4 h-4 accent-primary"
            />
            <label htmlFor="ck-select-all" className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider cursor-pointer">
              {clusteringKeys.split(",").map((s) => s.trim()).filter(Boolean).length === columns.length
                ? "Deselect All"
                : "Select All"}
            </label>
            <span className="ml-auto text-xs text-on-surface-variant">
              {clusteringKeys.split(",").map((s) => s.trim()).filter(Boolean).length}/{columns.length} selected
            </span>
          </div>
          {columns.map((col) => {
            const selected = clusteringKeys.split(",").map((s) => s.trim()).filter(Boolean).includes(col.name);
            return (
              <label
                key={col.name}
                className="flex items-center gap-3 px-2 py-2 hover:bg-surface-container-low rounded cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={selected}
                  onChange={(e) => {
                    const current = clusteringKeys.split(",").map((s) => s.trim()).filter(Boolean);
                    const next = e.target.checked
                      ? [...current, col.name]
                      : current.filter((c) => c !== col.name);
                    onFieldChange("clusteringKeys", next.join(", "));
                  }}
                  className="w-4 h-4 accent-primary shrink-0"
                />
                <span className="text-sm text-on-surface flex-1">{col.name}</span>
                <span className="text-xs text-on-surface-variant font-mono shrink-0">{col.type}</span>
              </label>
            );
          })}
        </div>
      </WorkspaceModal>

      {/* Data Retention Time in Days */}
      <div className="space-y-1">
        <label className="block text-xs font-medium text-gray-700">
          Data Retention Time in Days <span className="text-gray-400 font-normal">(optional)</span>
        </label>
        <input
          type="number"
          value={dataRetention}
          onChange={(e) => onFieldChange("dataRetention", e.target.value)}
          placeholder={tableType !== "permanent" ? "0 or 1" : "e.g. 7"}
          min={0}
          max={tableType !== "permanent" ? 1 : 90}
          className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
        {tableType !== "permanent" && (
          <p className="text-xs text-amber-600">
            Transient/temporary tables only support 0 or 1 day retention
          </p>
        )}
      </div>

      {/* Comment */}
      <div className="space-y-1">
        <label className="block text-xs font-medium text-gray-700">
          Comment <span className="text-gray-400 font-normal">(optional)</span>
        </label>
        <input
          type="text"
          value={tableComment}
          onChange={(e) => onFieldChange("comment", e.target.value)}
          placeholder="e.g. Customer master data"
          className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
      </div>

      {/* Masking Policy */}
      <div className="space-y-1">
        <label className="block text-xs font-medium text-gray-700">
          Masking Policy <span className="text-gray-400 font-normal">(optional)</span>
        </label>
        <div className="relative">
          <input
            type="text"
            value={(currentConfig.maskingPolicy as string) || "None"}
            readOnly
            placeholder="None"
            className="w-full rounded border border-gray-300 bg-white px-3 py-2 pr-8 text-sm text-gray-900 focus:border-blue-500 focus:outline-none cursor-pointer"
            onClick={() => setPolicyManagerOpen(true)}
          />
          <button
            type="button"
            onClick={() => setPolicyManagerOpen(true)}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-blue-600 transition-colors"
          >
            <Icon name="settings" size={14} />
          </button>
        </div>
        {maskingPoliciesLoading && (
          <p className="text-xs text-gray-400">Loading policies...</p>
        )}
      </div>

      {/* Masking Policy Manager Modal */}
      <MaskingPolicyManagerModal
        open={policyManagerOpen}
        onClose={() => setPolicyManagerOpen(false)}
        policies={maskingPolicies}
        selectedPolicy={(currentConfig.maskingPolicy as string) ?? ""}
        onSelect={(policyName) => onFieldChange("maskingPolicy", policyName)}
        onCreatePolicy={() => {
          setCreatePolicyModalOpen(true);
        }}
        onPolicyDeleted={(policyName) => {
          setMaskingPolicies((prev) => prev.filter((p) => p.name !== policyName));
        }}
        onPolicyUpdated={(oldName, newName) => {
          setMaskingPolicies((prev) => prev.map((p) => p.name === oldName ? { name: newName } : p));
          if ((currentConfig.maskingPolicy as string) === oldName) {
            onFieldChange("maskingPolicy", newName);
          }
        }}
        database={database}
        schema={schema}
        runtimeId={discoveryContext.runtimeId}
      />

      {/* Create Method */}
      <div className="space-y-1">
        <label className="block text-xs font-medium text-gray-700">Create Method</label>
        <select
          value={(currentConfig.createMethod as string) ?? "create_if_not_exists"}
          onChange={(e) => {
            const method = e.target.value;
            onFieldChange("createMethod", method);
            // Sync the ifNotExists flag for backward compatibility
            onFieldChange("ifNotExists", method === "create_if_not_exists");
          }}
          className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        >
          <option value="create_if_not_exists">CREATE IF NOT EXISTS</option>
          <option value="create_or_replace">CREATE OR REPLACE</option>
          <option value="create">CREATE (fail if exists)</option>
        </select>
        <p className="text-xs text-gray-400">
          {(currentConfig.createMethod as string) === "create_or_replace"
            ? "⚠️ This will drop and recreate the table if it already exists — all data will be lost"
            : (currentConfig.createMethod as string) === "create"
              ? "Will fail with an error if the table already exists"
              : "Creates the table only if it does not already exist (recommended)"}
        </p>
      </div>
    </div>
  );

  // ── Main Render ───────────────────────────────────────────────────────────

  return (
    <div className="flex h-full flex-col bg-surface-container-lowest">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-outline-variant shrink-0">
        <div className="flex items-center gap-2">
          <Icon name="table_chart" size={18} className="text-primary" />
          <div>
            <h3 className="font-headline text-[length:var(--text-title-sm)] text-on-surface">Create Table</h3>
            <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">DDL — create-table</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => deselectAll()}
          className="p-1 text-on-surface-variant hover:text-on-surface transition-colors"
          aria-label="Close"
        >
          <Icon name="close" size={18} />
        </button>
      </div>

      {/* Stage Content */}
      <div className="flex-1 overflow-y-auto px-4 py-3">
        {renderStage1()}
      </div>

      {/* Footer */}
      <div className="flex flex-col gap-2 px-4 py-3 border-t border-gray-200">
        {/* Runtime status messages */}
        {runtimeSuccess && (
          <div className="flex items-center gap-2 p-2 rounded bg-green-50 border border-green-200 text-sm text-green-700">
            <Icon name="check_circle" size={16} />
            <span className="truncate">Table created on runtime</span>
          </div>
        )}
        {runtimeError && (
          <div className="flex items-center gap-2 p-2 rounded bg-red-50 border border-red-200 text-sm text-red-700">
            <Icon name="error" size={16} />
            <span className="truncate">{runtimeError}</span>
          </div>
        )}
        <div className="flex items-center justify-end gap-2">
          {/* Create Table on Runtime button */}
          {canCreateOnRuntime && !tableSavedToSchema && (
            <button
              type="button"
              onClick={handleCreateOnRuntime}
              disabled={isCreatingOnRuntime}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-600 rounded hover:bg-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2 disabled:opacity-70 disabled:cursor-not-allowed"
            >
              {isCreatingOnRuntime ? (
                <>
                  <svg className="animate-spin h-3.5 w-3.5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Creating…
                </>
              ) : (
                <>
                  <Icon name="play_arrow" size={16} />
                  Create Table on Runtime
                </>
              )}
            </button>
          )}
          {tableSavedToSchema && (
            <span className="inline-flex items-center gap-1 px-3 py-2 text-sm text-green-700">
              <Icon name="check_circle" size={16} />
              Created
            </span>
          )}
          {/* Save button */}
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-70 disabled:cursor-not-allowed"
          >
            {isSaving ? (
              <>
                <svg className="animate-spin h-3.5 w-3.5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Saving…
              </>
            ) : (
              "Save"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
