"use client";

import React, { useState, useMemo, useCallback, useEffect } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { useSchemaDiscoveryStore } from "@/stores/schema-discovery-store";
import { ColumnTreeEditor } from "./column-tree-editor";
import { mockSchemaTree } from "./source-config-wizard";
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
  { id: 2, label: "Target & Mapping", icon: "swap_horiz" },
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
  const createTableOnRuntime = useSchemaDiscoveryStore((s) => s.createTable);
  const refetchSchemaTree = useSchemaDiscoveryStore((s) => s.refetchSchemaTree);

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

  const createTableMode = (currentConfig.createTableMode as "select-existing" | "create-new") ?? "create-new";
  const columns = (currentConfig.createTableColumns as ColumnDef[]) ?? [];
  const schema = (currentConfig.schema as string) ?? "";
  const database = (currentConfig.database as string) ?? "";
  const tableName = (currentConfig.tableName as string) ?? "";
  const tableType = (currentConfig.tableType as string) ?? "permanent";
  const ddlCollation = (currentConfig.ddlCollation as string) ?? "";
  const primaryKeys = (currentConfig.primaryKeys as string) ?? "";
  const clusteringKeys = (currentConfig.clusteringKeys as string) ?? "";
  const ifNotExists = (currentConfig.ifNotExists as boolean) ?? true;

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
        n.type === "source-table" &&
        n.config.wizardCompleted === true,
    );
  }, [connections, nodes, nodeId]);

  const hasUpstreamSource = upstreamSourceNodes.length > 0 && createTableMode === "create-new";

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

  // Column tree editor handlers
  const handleAddColumn = useCallback(
    (column: ColumnDef) => {
      onFieldChange("createTableColumns", [...columns, column]);
    },
    [columns, onFieldChange],
  );

  const handleUpdateColumn = useCallback(
    (index: number, column: ColumnDef) => {
      const updated = columns.map((c, i) => (i === index ? column : c));
      onFieldChange("createTableColumns", updated);
    },
    [columns, onFieldChange],
  );

  const handleRemoveColumn = useCallback(
    (index: number) => {
      onFieldChange(
        "createTableColumns",
        columns.filter((_, i) => i !== index),
      );
    },
    [columns, onFieldChange],
  );

  const handleToggleSelect = useCallback(
    (index: number) => {
      const updated = columns.map((c, i) =>
        i === index ? { ...c, selected: !c.selected } : c,
      );
      onFieldChange("createTableColumns", updated);
    },
    [columns, onFieldChange],
  );

  const handleSelectAll = useCallback(() => {
    const updated = columns.map((c) => ({ ...c, selected: true }));
    onFieldChange("createTableColumns", updated);
  }, [columns, onFieldChange]);

  const handleDeselectAll = useCallback(() => {
    const updated = columns.map((c) => ({ ...c, selected: false }));
    onFieldChange("createTableColumns", updated);
  }, [columns, onFieldChange]);

  // Source tables with columns from upstream source node(s)
  const sourceTablesWithColumns = useMemo(() => {
    const result: Array<{ tableName: string; columns: Array<{ name: string; type: string }> }> = [];
    for (const sourceNode of upstreamSourceNodes) {
      const selectedTableIds = (sourceNode.config.selectedTables as string[] | undefined) ?? [];
      const selectedColumnsMap = (sourceNode.config.selectedColumns as Record<string, string[]> | undefined) ?? {};
      for (const db of mockSchemaTree) {
        for (const sch of db.schemas) {
          for (const table of sch.tables) {
            if (selectedTableIds.includes(table.id)) {
              const colIds = selectedColumnsMap[table.id] ?? table.columns.map((c) => c.id);
              const cols = table.columns
                .filter((c) => colIds.includes(c.id))
                .map((c) => ({ name: c.name, type: c.type }));
              result.push({ tableName: table.name, columns: cols });
            }
          }
        }
      }
    }
    return result;
  }, [upstreamSourceNodes]);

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

  const addUserCreatedTable = useWorkspaceStore((s) => s.addUserCreatedTable);
  const [ddlExecuting, setDdlExecuting] = useState(false);
  const [ddlError, setDdlError] = useState<string | null>(null);

  const handleSaveTableToSchema = useCallback(async () => {
    if (!tableName.trim() || !schema || !effectiveDatabase) return;
    setDdlExecuting(true);
    setDdlError(null);

    // Call the DDL API to create the table on the runtime
    const result = await createTableOnRuntime(
      {
        database: effectiveDatabase,
        schema,
        tableName: tableName.trim(),
        columns: columns.map((c) => ({
          name: c.name,
          data_type: c.type,
          nullable: c.nullable ?? true,
        })),
        tableType: tableType,
        ifNotExists: ifNotExists,
      },
      discoveryContext,
    );

    setDdlExecuting(false);

    if (result.success) {
      // Also add to local state so other nodes can reference it immediately
      addUserCreatedTable({
        database: effectiveDatabase,
        schema,
        tableName: tableName.trim(),
        columns: columns.map((c) => ({ name: c.name, type: c.type, nullable: c.nullable })),
      });
      onFieldChange("tableSavedToSchema", true);
      // Refresh schema tree so the new table appears in dropdowns and schema browser
      refetchSchemaTree(discoveryContext);
    } else {
      setDdlError(result.error ?? "Failed to create table");
    }
  }, [tableName, schema, effectiveDatabase, columns, tableType, ifNotExists, createTableOnRuntime, discoveryContext, addUserCreatedTable, onFieldChange, refetchSchemaTree]);

  const tableSavedToSchema = (currentConfig.tableSavedToSchema as boolean) ?? false;

  // Track previous column count and table name to detect changes after save
  const prevColumnsLengthRef = React.useRef(columns.length);
  const prevTableNameRef = React.useRef(tableName);

  useEffect(() => {
    // Only reset if something actually changed after it was saved
    if (tableSavedToSchema) {
      const columnsChanged = prevColumnsLengthRef.current !== columns.length;
      const nameChanged = prevTableNameRef.current !== tableName;
      if (columnsChanged || nameChanged) {
        onFieldChange("tableSavedToSchema", false);
      }
    }
    prevColumnsLengthRef.current = columns.length;
    prevTableNameRef.current = tableName;
  }, [columns.length, tableName, tableSavedToSchema, onFieldChange]);

  const handleSave = useCallback(() => {
    onFieldChange("createTableWizardStage", currentStage);
    // Save column mappings from workspace store
    const currentMappings = useWorkspaceStore.getState().columnMappings;
    onFieldChange("columnMappings", currentMappings.filter((m) => m.mapped));
    onFieldChange("mappedColumnCount", currentMappings.filter((m) => m.mapped).length);
    deselectAll();
  }, [onFieldChange, currentStage, deselectAll]);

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

      {/* Table Mode Toggle */}
      <div className="space-y-1">
        <label className="block text-xs font-medium text-gray-700">Table</label>
        <div className="flex rounded border border-gray-300 overflow-hidden">
          <button
            type="button"
            onClick={() => handleModeChange("select-existing")}
            className={`flex-1 px-3 py-2 text-xs font-medium transition-colors ${
              createTableMode === "select-existing"
                ? "bg-blue-600 text-white"
                : "bg-white text-gray-700 hover:bg-gray-50"
            }`}
          >
            Select Existing
          </button>
          <button
            type="button"
            onClick={() => handleModeChange("create-new")}
            className={`flex-1 px-3 py-2 text-xs font-medium transition-colors ${
              createTableMode === "create-new"
                ? "bg-blue-600 text-white"
                : "bg-white text-gray-700 hover:bg-gray-50"
            }`}
          >
            Create New
          </button>
        </div>
      </div>

      {/* Table input based on mode */}
      {createTableMode === "select-existing" ? (
        <div className="space-y-1">
          <select
            value={tableName}
            onChange={(e) => handleTableSelect(e.target.value)}
            className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="">Select Table...</option>
            {tableOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <div className="space-y-1">
          <input
            type="text"
            value={tableName}
            onChange={(e) => onFieldChange("tableName", e.target.value)}
            placeholder="Enter new table name"
            className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>
      )}

      {/* Columns Section */}
      <div className="space-y-1">
        <label className="block text-xs font-medium text-gray-700">Columns</label>

        {/* Import Source Schema Button */}
        {hasUpstreamSource && (
          <div className="mb-2">
            <button
              type="button"
              onClick={handleImportSourceSchema}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium rounded border border-green-300 text-green-700 bg-green-50 hover:bg-green-100 transition-colors"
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

        <ColumnTreeEditor
          columns={columns}
          onAdd={handleAddColumn}
          onUpdate={handleUpdateColumn}
          onRemove={handleRemoveColumn}
          onToggleSelect={handleToggleSelect}
          onSelectAll={handleSelectAll}
          onDeselectAll={handleDeselectAll}
        />
      </div>

      {/* Save Table to Schema button (only in Create New mode with valid data) */}
      {createTableMode === "create-new" && tableName.trim() && schema && columns.length > 0 && (
        <div className="space-y-1">
          {tableSavedToSchema ? (
            <div className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-green-700 bg-green-50 border border-green-200 rounded">
              <Icon name="check_circle" size={14} />
              Table created on runtime
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={handleSaveTableToSchema}
                disabled={ddlExecuting}
                className={`w-full flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium rounded border transition-colors ${
                  ddlExecuting
                    ? "border-gray-200 text-gray-400 bg-gray-50 cursor-not-allowed"
                    : "border-blue-300 text-blue-700 bg-blue-50 hover:bg-blue-100"
                }`}
              >
                {ddlExecuting ? (
                  <>
                    <Icon name="hourglass_empty" size={16} className="animate-spin" />
                    Creating table...
                  </>
                ) : (
                  <>
                    <Icon name="save" size={16} />
                    Create Table on Runtime
                  </>
                )}
              </button>
              {ddlError && (
                <div className="flex items-center gap-2 px-3 py-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded">
                  <Icon name="error" size={14} />
                  <span>{ddlError}</span>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Table Type */}
      <div className="space-y-1">
        <label className="block text-xs font-medium text-gray-700">Table Type</label>
        <select
          value={tableType}
          onChange={(e) => onFieldChange("tableType", e.target.value)}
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

      {/* Primary Keys */}
      <div className="space-y-1">
        <label className="block text-xs font-medium text-gray-700">Primary Keys</label>
        <input
          type="text"
          value={primaryKeys}
          onChange={(e) => onFieldChange("primaryKeys", e.target.value)}
          placeholder="e.g. id, composite_key"
          className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
      </div>

      {/* Clustering Keys */}
      <div className="space-y-1">
        <label className="block text-xs font-medium text-gray-700">Clustering Keys</label>
        <input
          type="text"
          value={clusteringKeys}
          onChange={(e) => onFieldChange("clusteringKeys", e.target.value)}
          placeholder="e.g. created_at, region"
          className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
      </div>

      {/* IF NOT EXISTS */}
      <div className="space-y-1">
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input
            type="checkbox"
            checked={ifNotExists}
            onChange={(e) => onFieldChange("ifNotExists", e.target.checked)}
            className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
          />
          IF NOT EXISTS
        </label>
      </div>
    </div>
  );

  // ── Stage 2 Render ──────────────────────────────────────────────────────────

  const renderStage2 = () => (
    <div className="space-y-4">
      {/* Source Tables */}
      <div className="space-y-1">
        <label className="block text-xs font-medium text-gray-700">
          Source Tables
        </label>
        <div className="border border-gray-200 rounded overflow-hidden max-h-60 overflow-y-auto">
          {sourceTablesWithColumns.length === 0 ? (
            <div className="px-3 py-3 text-center text-xs text-gray-400">
              No source tables found.
            </div>
          ) : (
            sourceTablesWithColumns.map((table) => (
              <div key={table.tableName} className="border-b border-gray-100 last:border-b-0">
                <div className="flex items-center gap-2 px-3 py-2 bg-gray-50">
                  <Icon name="table_chart" size={14} className="text-blue-500" />
                  <span className="text-xs font-medium text-gray-800">{table.tableName}</span>
                  <span className="text-[10px] text-gray-400 ml-auto">{table.columns.length} cols</span>
                </div>
                <div className="pl-6">
                  {table.columns.map((col, idx) => (
                    <div key={`${col.name}-${idx}`} className="flex items-center gap-2 px-3 py-1 border-b border-gray-50 last:border-b-0">
                      <span className="text-xs text-gray-600">{col.name}</span>
                      <span className="text-[10px] text-gray-400 font-mono ml-auto">{col.type}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Target Table */}
      <div className="space-y-1">
        <label className="block text-xs font-medium text-gray-700">
          Target Table
        </label>
        <div className="border border-gray-200 rounded overflow-hidden">
          {tableName ? (
            <div>
              <div className="flex items-center gap-2 px-3 py-2 bg-green-50">
                <Icon name="table_chart" size={14} className="text-green-600" />
                <span className="text-xs font-medium text-gray-800">{tableName}</span>
                <span className="text-[10px] text-gray-400 ml-auto">
                  {effectiveDatabase}.{schema}
                </span>
              </div>
              <div className="pl-6">
                {columns.map((col, idx) => (
                  <div key={`${col.name}-${idx}`} className="flex items-center gap-2 px-3 py-1 border-b border-gray-50 last:border-b-0">
                    <span className="text-xs text-gray-600">{col.name}</span>
                    <span className="text-[10px] text-gray-400 font-mono ml-auto">{col.type}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="px-3 py-3 text-center text-xs text-gray-400">
              No table configured.
            </div>
          )}
        </div>
      </div>

      {/* Map Columns Button */}
      <button
        type="button"
        onClick={handleMapColumns}
        disabled={columns.length === 0 || sourceTablesWithColumns.length === 0}
        className={`w-full flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium rounded border transition-colors ${
          columns.length === 0 || sourceTablesWithColumns.length === 0
            ? "border-gray-200 text-gray-400 bg-gray-50 cursor-not-allowed"
            : "border-blue-300 text-blue-700 bg-blue-50 hover:bg-blue-100"
        }`}
      >
        <Icon name="swap_horiz" size={16} />
        Map Columns
      </button>

      {/* Mapping Summary */}
      <div className="flex items-center justify-between px-3 py-2 bg-gray-50 border border-gray-200 rounded">
        <span className="text-xs font-medium text-gray-700">Mapping Summary</span>
        <span className="text-xs text-gray-500">
          {mappedCount} column{mappedCount !== 1 ? "s" : ""} mapped
        </span>
      </div>
    </div>
  );

  // ── Main Render ───────────────────────────────────────────────────────────

  return (
    <div className="flex h-full flex-col border-l border-gray-200 bg-white">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
        <div>
          <h3 className="text-sm font-semibold text-gray-900">Create Table</h3>
          <p className="text-xs text-gray-500">DDL — create-table</p>
        </div>
        <button
          type="button"
          onClick={() => deselectAll()}
          className="p-1 text-gray-400 hover:text-gray-600 transition-colors"
          aria-label="Close"
        >
          <Icon name="close" size={18} />
        </button>
      </div>

      {/* Stepper */}
      <div className="flex items-center gap-1 px-4 py-3 border-b border-gray-200">
        {STAGES.map((stage, index) => (
          <div key={stage.id} className="flex items-center gap-1">
            {index > 0 && (
              <Icon name="chevron_right" size={14} className="text-gray-400" />
            )}
            <button
              type="button"
              onClick={() => {
                if (stage.id <= currentStage) setCurrentStage(stage.id);
              }}
              disabled={stage.id > currentStage}
              className={`flex items-center gap-1 px-2 py-1 text-xs font-medium rounded transition-colors ${
                currentStage === stage.id
                  ? "text-blue-600 bg-blue-50"
                  : stage.id < currentStage
                    ? "text-gray-600 hover:text-blue-600 cursor-pointer"
                    : "text-gray-400 cursor-not-allowed"
              }`}
            >
              <Icon name={stage.icon} size={14} />
              <span>{stage.label}</span>
            </button>
          </div>
        ))}
      </div>

      {/* Stage Content */}
      <div className="flex-1 overflow-y-auto px-4 py-3">
        {currentStage === 1 && renderStage1()}
        {currentStage === 2 && renderStage2()}
      </div>

      {/* Navigation */}
      <div className="flex items-center justify-between px-4 py-3 border-t border-gray-200">
        {currentStage === 1 ? (
          <>
            <div />
            <button
              type="button"
              onClick={() => setCurrentStage(2)}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
            >
              Next
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setCurrentStage(1)}
              className="px-3 py-1.5 text-sm text-gray-600 border border-gray-300 rounded hover:bg-gray-50"
            >
              Back
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
            >
              Save
            </button>
          </>
        )}
      </div>
    </div>
  );
}
