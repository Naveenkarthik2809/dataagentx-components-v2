"use client";

import { useState, useMemo, useCallback } from "react";
import { Icon } from "@/components/ui/icon";
import {
  connectorAuthConfigs,
  mapAuthFieldsToConfigFields,
  getRuntimeTargetTables,
  getRuntimeSchemaTree,
  getRuntimeDatabases,
  getRuntimeSchemas,
  getRuntimeTables,
  getRuntimeTableColumns,
  type RuntimeColumn as RuntimeCol,
} from "@/lib/pipeline-workspace/mock/node-configs-mock";
import {
  TextField,
  SelectField,
  BooleanField,
} from "@/components/pipeline-workspace/config-fields";
import type { ColumnItem } from "@/components/pipeline-workspace/column-mapping-drawer";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import type { ConfigField } from "@/lib/pipeline-workspace/types";
import type { AuthField } from "@/lib/mock/generators/connection-wizard";

// ── Mock Schema Tree Data ───────────────────────────────────────────────────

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

interface DatabaseEntry {
  database: string;
  schemas: SchemaEntry[];
}

const mockSchemaTree: DatabaseEntry[] = [
  {
    database: "analytics_db",
    schemas: [
      {
        name: "public",
        tables: [
          { id: "t1", name: "users", columns: [{ id: "c1", name: "id", type: "INT" }, { id: "c2", name: "email", type: "VARCHAR" }, { id: "c3", name: "name", type: "VARCHAR" }, { id: "c4", name: "created_at", type: "TIMESTAMP" }] },
          { id: "t2", name: "orders", columns: [{ id: "c5", name: "id", type: "INT" }, { id: "c6", name: "user_id", type: "INT" }, { id: "c7", name: "total", type: "DECIMAL" }, { id: "c8", name: "status", type: "VARCHAR" }, { id: "c9", name: "created_at", type: "TIMESTAMP" }] },
          { id: "t3", name: "products", columns: [{ id: "c10", name: "id", type: "INT" }, { id: "c11", name: "name", type: "VARCHAR" }, { id: "c12", name: "price", type: "DECIMAL" }, { id: "c13", name: "category", type: "VARCHAR" }] },
        ],
      },
      {
        name: "staging",
        tables: [
          { id: "t4", name: "raw_events", columns: [{ id: "c14", name: "event_id", type: "UUID" }, { id: "c15", name: "event_type", type: "VARCHAR" }, { id: "c16", name: "payload", type: "JSONB" }, { id: "c17", name: "timestamp", type: "TIMESTAMP" }] },
          { id: "t5", name: "raw_sessions", columns: [{ id: "c18", name: "session_id", type: "UUID" }, { id: "c19", name: "user_id", type: "INT" }, { id: "c20", name: "started_at", type: "TIMESTAMP" }, { id: "c21", name: "ended_at", type: "TIMESTAMP" }] },
        ],
      },
    ],
  },
];

// ── Types ───────────────────────────────────────────────────────────────────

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

// ── Fallback Auth Fields ────────────────────────────────────────────────────

const FALLBACK_AUTH_FIELDS: AuthField[] = [
  { name: "host", label: "Host", type: "text", required: true, placeholder: "hostname or IP address", validation: { minLength: 1 } },
  { name: "port", label: "Port", type: "text", required: true, placeholder: "5432", validation: { pattern: "^[0-9]{1,5}$" } },
  { name: "database", label: "Database", type: "text", required: true, placeholder: "database name", validation: { minLength: 1 } },
  { name: "username", label: "Username", type: "text", required: true, placeholder: "username", validation: { minLength: 1 } },
  { name: "password", label: "Password", type: "password", required: true, placeholder: "Enter password" },
  { name: "ssl", label: "Use SSL", type: "toggle", required: false, defaultValue: true },
];

// ── Mock Existing Connections ───────────────────────────────────────────────

const mockExistingConnections = [
  { id: "conn-1", name: "Production PostgreSQL", connectorId: "postgresql", authConfig: { host: "prod-db.example.com", port: "5432", database: "analytics", username: "admin", ssl: true } },
  { id: "conn-2", name: "Staging Snowflake", connectorId: "snowflake", authConfig: { account: "org-staging", warehouse: "COMPUTE_WH", username: "etl_user", role: "SYSADMIN" } },
  { id: "conn-3", name: "BigQuery Analytics", connectorId: "bigquery", authConfig: { projectId: "analytics-prod", location: "US" } },
  { id: "conn-4", name: "Dev MySQL", connectorId: "mysql", authConfig: { host: "localhost", port: "3306", database: "dev_db", username: "root" } },
  { id: "conn-5", name: "Data Lake S3", connectorId: "amazon s3", authConfig: { bucket: "data-lake-prod", region: "us-east-1" } },
];

// ── Component ───────────────────────────────────────────────────────────────

/**
 * SourceConfigWizard — 4-stage configuration wizard for source-table nodes.
 *
 * Replaces the flat ConnectionAuthSection with a guided flow:
 *   1. Configure Auth → 2. Discover Schemas → 3. Target & Mapping → 4. Preview
 */
export function SourceConfigWizard({
  nodeId,
  connectorId,
  currentConfig,
  onFieldChange,
}: SourceConfigWizardProps) {
  const [currentStage, setCurrentStage] = useState<1 | 2 | 3 | 4>(1);
  const [authConfig, setAuthConfig] = useState<Record<string, unknown>>({});
  const [selectedTables, setSelectedTables] = useState<string[]>([]);
  const [selectedColumns, setSelectedColumns] = useState<Record<string, string[]>>({});
  const [showExistingConnections, setShowExistingConnections] = useState(false);
  const [selectedAuthMethodId, setSelectedAuthMethodId] = useState<string | null>(null);
  const [expandedSchemas, setExpandedSchemas] = useState<string[]>([]);
  const [expandedTables, setExpandedTables] = useState<string[]>([]);
  const [targetTable, setTargetTable] = useState<string>("");
  const [targetDatabase, setTargetDatabase] = useState<string>("");
  const [targetSchema, setTargetSchema] = useState<string>("");

  const runtimeEnvironment = useWorkspaceStore((s) => s.runtimeEnvironment);

  // ── Derived data ──────────────────────────────────────────────────────────

  const connectorConfig = useMemo(() => {
    const found = connectorAuthConfigs.find((c) => c.connectorId === connectorId);
    if (found) return found;
    // Fallback generic config
    return {
      connectorId,
      connectorName: connectorId.charAt(0).toUpperCase() + connectorId.slice(1),
      authMethods: [{
        id: "generic-auth",
        name: "Standard Authentication",
        description: "Connect using host, port, username, and password",
        fields: FALLBACK_AUTH_FIELDS,
      }],
    };
  }, [connectorId]);

  const authMethods = connectorConfig?.authMethods ?? [];

  const activeAuthMethod = useMemo(() => {
    if (!authMethods.length) return null;
    if (selectedAuthMethodId) {
      return authMethods.find((m) => m.id === selectedAuthMethodId) ?? authMethods[0];
    }
    return authMethods[0];
  }, [authMethods, selectedAuthMethodId]);

  const configFields: ConfigField[] = useMemo(() => {
    if (!activeAuthMethod) return [];
    return mapAuthFieldsToConfigFields(activeAuthMethod.fields);
  }, [activeAuthMethod]);

  const matchingConnections = useMemo(
    () => mockExistingConnections.filter((c) => c.connectorId === connectorId),
    [connectorId]
  );

  // ── Handlers ──────────────────────────────────────────────────────────────

  const handleAuthFieldChange = useCallback(
    (fieldName: string, value: unknown) => {
      setAuthConfig((prev) => {
        const next = { ...prev, [fieldName]: value };
        onFieldChange("connectionAuth", next);
        return next;
      });
    },
    [onFieldChange]
  );

  const handleSelectExistingConnection = useCallback(
    (connectionId: string) => {
      const connection = mockExistingConnections.find((c) => c.id === connectionId);
      if (!connection) return;

      // Auto-fill auth fields from the existing connection
      setAuthConfig(connection.authConfig);
      onFieldChange("connectionAuth", connection.authConfig);
      setShowExistingConnections(false);

      // Auto-advance to Stage 2
      setCurrentStage(2);
    },
    [onFieldChange]
  );

  const handleNextFromStage1 = useCallback(() => {
    // Validate required fields
    if (!activeAuthMethod) return;

    const requiredFields = activeAuthMethod.fields.filter((f) => f.required);
    const allFilled = requiredFields.every((f) => {
      const val = authConfig[f.name];
      if (f.type === "toggle") return true; // toggles always have a value
      return val !== undefined && val !== null && val !== "";
    });

    if (!allFilled) {
      // Mark fields as needing validation — for now just don't advance
      return;
    }

    setCurrentStage(2);
  }, [activeAuthMethod, authConfig]);

  // ── Schema Tree Helpers ───────────────────────────────────────────────────

  const allTables = useMemo(() => {
    const tables: SchemaTable[] = [];
    for (const db of mockSchemaTree) {
      for (const schema of db.schemas) {
        for (const table of schema.tables) {
          tables.push(table);
        }
      }
    }
    return tables;
  }, []);

  const totalSelectedColumns = useMemo(() => {
    return Object.values(selectedColumns).reduce((sum, cols) => sum + cols.length, 0);
  }, [selectedColumns]);

  const handleToggleSchema = useCallback((schemaKey: string) => {
    setExpandedSchemas((prev) =>
      prev.includes(schemaKey) ? prev.filter((s) => s !== schemaKey) : [...prev, schemaKey]
    );
  }, []);

  const handleToggleTableExpand = useCallback((tableId: string) => {
    setExpandedTables((prev) =>
      prev.includes(tableId) ? prev.filter((t) => t !== tableId) : [...prev, tableId]
    );
  }, []);

  const handleToggleTable = useCallback((table: SchemaTable) => {
    const isSelected = selectedTables.includes(table.id);
    if (isSelected) {
      // Deselect table and all its columns
      setSelectedTables((prev) => prev.filter((id) => id !== table.id));
      setSelectedColumns((prev) => {
        const next = { ...prev };
        delete next[table.id];
        return next;
      });
    } else {
      // Select table and all its columns
      setSelectedTables((prev) => [...prev, table.id]);
      setSelectedColumns((prev) => ({
        ...prev,
        [table.id]: table.columns.map((c) => c.id),
      }));
    }
  }, [selectedTables]);

  const handleToggleColumn = useCallback((tableId: string, columnId: string) => {
    setSelectedColumns((prev) => {
      const currentCols = prev[tableId] ?? [];
      const isSelected = currentCols.includes(columnId);
      let nextCols: string[];

      if (isSelected) {
        nextCols = currentCols.filter((id) => id !== columnId);
      } else {
        nextCols = [...currentCols, columnId];
      }

      // If all columns are deselected, remove the table from selectedTables
      if (nextCols.length === 0) {
        setSelectedTables((prevTables) => prevTables.filter((id) => id !== tableId));
        const next = { ...prev };
        delete next[tableId];
        return next;
      }

      // If at least one column is selected, ensure table is in selectedTables
      setSelectedTables((prevTables) => {
        if (!prevTables.includes(tableId)) {
          return [...prevTables, tableId];
        }
        return prevTables;
      });

      return { ...prev, [tableId]: nextCols };
    });
  }, []);

  const handleSelectAll = useCallback(() => {
    const allTableIds = allTables.map((t) => t.id);
    const allCols: Record<string, string[]> = {};
    for (const table of allTables) {
      allCols[table.id] = table.columns.map((c) => c.id);
    }
    setSelectedTables(allTableIds);
    setSelectedColumns(allCols);
  }, [allTables]);

  const handleDeselectAll = useCallback(() => {
    setSelectedTables([]);
    setSelectedColumns({});
  }, []);

  // ── Render helpers ────────────────────────────────────────────────────────

  const renderField = (field: ConfigField) => {
    const value = authConfig[field.name] ?? field.defaultValue ?? (field.type === "boolean" ? false : "");

    const handleChange = (newValue: unknown) => {
      handleAuthFieldChange(field.name, newValue);
    };

    switch (field.type) {
      case "select":
        return <SelectField field={field} value={value} onChange={handleChange} />;
      case "boolean":
        return <BooleanField field={field} value={value} onChange={handleChange} />;
      default:
        return <TextField field={field} value={value} onChange={handleChange} />;
    }
  };

  // ── Stage 1 Content ───────────────────────────────────────────────────────

  const renderStage1 = () => {
    return (
      <div className="space-y-4">
        {/* Select Existing Connection */}
        <div>
          <button
            type="button"
            onClick={() => setShowExistingConnections(!showExistingConnections)}
            className="flex items-center gap-2 w-full px-3 py-2 text-sm font-medium text-blue-600 border border-blue-200 rounded hover:bg-blue-50 transition-colors"
          >
            <Icon name="link" size={16} />
            <span>Select Existing Connection</span>
            <Icon
              name={showExistingConnections ? "expand_less" : "expand_more"}
              size={16}
              className="ml-auto"
            />
          </button>

          {showExistingConnections && (
            <div className="mt-2 border border-gray-200 rounded overflow-hidden">
              {matchingConnections.length === 0 ? (
                <div className="px-3 py-2 text-xs text-gray-400">
                  No existing connections for this connector
                </div>
              ) : (
                matchingConnections.map((conn) => (
                  <button
                    key={conn.id}
                    type="button"
                    onClick={() => handleSelectExistingConnection(conn.id)}
                    className="flex items-center gap-2 w-full px-3 py-2 text-sm text-left text-gray-700 hover:bg-gray-50 border-b border-gray-100 last:border-b-0 transition-colors"
                  >
                    <Icon name="cloud_done" size={14} className="text-green-500" />
                    <span>{conn.name}</span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        {/* Divider */}
        <div className="flex items-center gap-3">
          <div className="flex-1 border-t border-gray-200" />
          <span className="text-xs text-gray-400">or configure new</span>
          <div className="flex-1 border-t border-gray-200" />
        </div>

        {/* Auth Method Selector (if multiple methods) */}
        {authMethods.length > 1 && (
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Authentication Method
            </label>
            <select
              value={activeAuthMethod?.id ?? ""}
              onChange={(e) => {
                setSelectedAuthMethodId(e.target.value);
                // Reset auth config when switching methods
                setAuthConfig({});
                onFieldChange("connectionAuth", {});
              }}
              className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-1 focus:border-blue-500 focus:ring-blue-500"
            >
              {authMethods.map((method) => (
                <option key={method.id} value={method.id}>
                  {method.name}
                </option>
              ))}
            </select>
            {activeAuthMethod?.description && (
              <p className="text-xs text-gray-400 mt-1">{activeAuthMethod.description}</p>
            )}
          </div>
        )}

        {/* Dynamic Auth Fields */}
        <div className="space-y-3">
          {configFields.map((field) => (
            <div key={field.name}>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                {field.label}
                {field.validation?.required && (
                  <span className="text-red-400 ml-0.5">*</span>
                )}
              </label>
              {renderField(field)}
            </div>
          ))}
        </div>
      </div>
    );
  };

  // ── Stage 2 Content ───────────────────────────────────────────────────────

  const renderStage2 = () => {
    return (
      <div className="space-y-3">
        {/* Summary bar */}
        <div className="flex items-center justify-between px-3 py-2 bg-gray-50 border border-gray-200 rounded">
          <span className="text-xs font-medium text-gray-700">
            {selectedTables.length} table{selectedTables.length !== 1 ? "s" : ""}, {totalSelectedColumns} column{totalSelectedColumns !== 1 ? "s" : ""} selected
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSelectAll}
              className="text-xs text-blue-600 hover:text-blue-700 font-medium"
            >
              Select All
            </button>
            <button
              type="button"
              onClick={handleDeselectAll}
              className="text-xs text-gray-500 hover:text-gray-700 font-medium"
            >
              Deselect All
            </button>
          </div>
        </div>

        {/* Schema Tree */}
        <div className="border border-gray-200 rounded overflow-hidden">
          {mockSchemaTree.map((db) => (
            <div key={db.database}>
              {/* Database header */}
              <div className="px-3 py-2 bg-gray-100 border-b border-gray-200">
                <span className="text-xs font-semibold text-gray-700 uppercase tracking-wide">
                  <Icon name="database" size={14} className="inline mr-1 text-gray-500" />
                  {db.database}
                </span>
              </div>

              {/* Schemas */}
              {db.schemas.map((schema) => {
                const schemaKey = `${db.database}.${schema.name}`;
                const isSchemaExpanded = expandedSchemas.includes(schemaKey);

                return (
                  <div key={schemaKey}>
                    {/* Schema row */}
                    <button
                      type="button"
                      onClick={() => handleToggleSchema(schemaKey)}
                      className="flex items-center gap-2 w-full px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 border-b border-gray-100 transition-colors"
                    >
                      <Icon
                        name={isSchemaExpanded ? "expand_more" : "chevron_right"}
                        size={16}
                        className="text-gray-400"
                      />
                      <Icon name="folder" size={14} className="text-yellow-600" />
                      <span className="font-medium">{schema.name}</span>
                      <span className="text-xs text-gray-400 ml-auto">
                        {schema.tables.length} table{schema.tables.length !== 1 ? "s" : ""}
                      </span>
                    </button>

                    {/* Tables within schema */}
                    {isSchemaExpanded && (
                      <div className="pl-4">
                        {schema.tables.map((table) => {
                          const isTableSelected = selectedTables.includes(table.id);
                          const isTableExpanded = expandedTables.includes(table.id);
                          const tableColumns = selectedColumns[table.id] ?? [];

                          return (
                            <div key={table.id} className="border-b border-gray-50 last:border-b-0">
                              {/* Table row */}
                              <div className="flex items-center gap-2 px-3 py-1.5 hover:bg-gray-50 transition-colors">
                                <button
                                  type="button"
                                  onClick={() => handleToggleTableExpand(table.id)}
                                  className="flex-shrink-0"
                                >
                                  <Icon
                                    name={isTableExpanded ? "expand_more" : "chevron_right"}
                                    size={14}
                                    className="text-gray-400"
                                  />
                                </button>
                                <input
                                  type="checkbox"
                                  checked={isTableSelected}
                                  onChange={() => handleToggleTable(table)}
                                  className="h-3.5 w-3.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                                />
                                <Icon name="table_chart" size={14} className="text-blue-500" />
                                <span className="text-sm text-gray-700">{table.name}</span>
                                <span className="text-xs text-gray-400 ml-auto">
                                  {tableColumns.length}/{table.columns.length} cols
                                </span>
                              </div>

                              {/* Columns within table */}
                              {isTableExpanded && (
                                <div className="pl-10 pb-1">
                                  {table.columns.map((col) => {
                                    const isColSelected = tableColumns.includes(col.id);

                                    return (
                                      <div
                                        key={col.id}
                                        className="flex items-center gap-2 px-3 py-1 hover:bg-gray-50 transition-colors"
                                      >
                                        <input
                                          type="checkbox"
                                          checked={isColSelected}
                                          onChange={() => handleToggleColumn(table.id, col.id)}
                                          className="h-3 w-3 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                                        />
                                        <span className="text-xs text-gray-700">{col.name}</span>
                                        <span className="text-xs text-gray-400 ml-auto font-mono">
                                          {col.type}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    );
  };

  // ── Stage 3 Content (Target & Mapping) ─────────────────────────────────────

  const renderStage3 = () => {
    // Get runtime-aware cascading options
    const databaseOptions = getRuntimeDatabases(runtimeEnvironment);
    const schemaOptions = targetDatabase
      ? getRuntimeSchemas(runtimeEnvironment)
      : [];
    const tableOptions = targetDatabase && targetSchema
      ? getRuntimeTables(runtimeEnvironment, targetDatabase, targetSchema)
      : [];

    // Get columns for the selected target table (for mapping)
    const targetColumns: RuntimeCol[] = targetDatabase && targetSchema && targetTable
      ? getRuntimeTableColumns(runtimeEnvironment, targetDatabase, targetSchema, targetTable)
      : [];

    // Build source columns from selected tables/columns in Stage 2
    const sourceColumnsForMapping: ColumnItem[] = [];
    for (const table of allTables) {
      if (!selectedTables.includes(table.id)) continue;
      const colIds = selectedColumns[table.id] ?? [];
      for (const col of table.columns) {
        if (colIds.includes(col.id)) {
          sourceColumnsForMapping.push({ id: col.id, name: `${table.name}.${col.name}`, type: col.type });
        }
      }
    }

    // Get current column mappings from workspace store
    const storeMappings = useWorkspaceStore.getState().columnMappings;
    const mappedCount = storeMappings.filter((m) => m.mapped).length;

    const handleOpenMapper = () => {
      // Populate workspace store with source columns for the ColumnMapper to use
      const newMappings: import("@/lib/pipeline-workspace/types").ColumnMapping[] = sourceColumnsForMapping.map((col) => {
        // Check if there's an existing mapping for this column
        const existing = storeMappings.find((m) => m.sourceColumn === col.name);
        return {
          sourceColumn: col.name,
          sourceType: col.type,
          destinationColumn: existing?.destinationColumn ?? "",
          destinationType: existing?.destinationType ?? "",
          mapped: existing?.mapped ?? false,
        };
      });
      useWorkspaceStore.getState().setColumnMappings(newMappings);
      useWorkspaceStore.getState().setColumnMapperOpen(true);
    };

    const handleRemoveSourceColumn = (colId: string) => {
      // Find which table this column belongs to and remove it
      for (const table of allTables) {
        const colIds = selectedColumns[table.id] ?? [];
        if (colIds.includes(colId)) {
          const nextCols = colIds.filter((id) => id !== colId);
          if (nextCols.length === 0) {
            setSelectedTables((prev) => prev.filter((id) => id !== table.id));
            setSelectedColumns((prev) => {
              const next = { ...prev };
              delete next[table.id];
              return next;
            });
          } else {
            setSelectedColumns((prev) => ({ ...prev, [table.id]: nextCols }));
          }
          break;
        }
      }
    };

    return (
      <div className="space-y-4">
        {/* Cascading Target Selectors */}
        <div className="space-y-3">
          {/* Database selector */}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Database<span className="text-red-400 ml-0.5">*</span>
            </label>
            <select
              value={targetDatabase}
              onChange={(e) => {
                setTargetDatabase(e.target.value);
                setTargetSchema("");
                setTargetTable("");
              }}
              className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-1 focus:border-blue-500 focus:ring-blue-500"
            >
              <option value="">Select database...</option>
              {databaseOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

          {/* Schema selector */}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Schema<span className="text-red-400 ml-0.5">*</span>
            </label>
            <select
              value={targetSchema}
              onChange={(e) => {
                setTargetSchema(e.target.value);
                setTargetTable("");
              }}
              disabled={!targetDatabase}
              className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-1 focus:border-blue-500 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <option value="">Select schema...</option>
              {schemaOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

          {/* Table selector */}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Target Table<span className="text-red-400 ml-0.5">*</span>
            </label>
            <select
              value={targetTable}
              onChange={(e) => setTargetTable(e.target.value)}
              disabled={!targetSchema}
              className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-1 focus:border-blue-500 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <option value="">Select target table...</option>
              {tableOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Target table columns preview */}
        {targetTable && targetColumns.length > 0 && (
          <div>
            <label className="text-xs font-medium text-gray-600 mb-1 block">
              Target Columns ({targetColumns.length})
            </label>
            <div className="border border-gray-200 rounded max-h-32 overflow-y-auto divide-y divide-gray-100">
              {targetColumns.map((col, idx) => (
                <div key={idx} className="flex items-center justify-between px-3 py-1 text-xs">
                  <span className="text-gray-800 font-mono">{col.name}</span>
                  <span className="text-gray-400 font-mono">{col.type}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Source Columns List (with delete) */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-medium text-gray-600">
              Source Columns ({sourceColumnsForMapping.length})
            </label>
          </div>
          <div className="border border-gray-200 rounded max-h-48 overflow-y-auto divide-y divide-gray-100">
            {sourceColumnsForMapping.length === 0 ? (
              <div className="px-3 py-3 text-xs text-gray-400 text-center">No columns selected</div>
            ) : (
              sourceColumnsForMapping.map((col) => (
                <div key={col.id} className="flex items-center justify-between px-3 py-1.5 hover:bg-gray-50">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-sm text-gray-800 truncate">{col.name}</span>
                    <span className="text-[10px] text-gray-400 font-mono shrink-0">{col.type}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveSourceColumn(col.id)}
                    className="p-0.5 text-gray-400 hover:text-red-500 transition-colors shrink-0"
                    title="Remove column"
                  >
                    <Icon name="close" size={12} />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Map Columns button — opens existing ColumnMapper modal */}
        {targetTable && sourceColumnsForMapping.length > 0 && (
          <div>
            <button
              type="button"
              onClick={handleOpenMapper}
              className="flex items-center gap-2 w-full px-3 py-2.5 text-sm font-medium text-blue-600 border border-blue-200 rounded hover:bg-blue-50 transition-colors"
            >
              <Icon name="swap_horiz" size={18} />
              <span>
                {mappedCount > 0
                  ? `Edit Column Mapping (${mappedCount} mapped)`
                  : "Map Columns to Target"}
              </span>
            </button>
            {mappedCount > 0 && (
              <p className="text-xs text-green-600 mt-1 flex items-center gap-1">
                <Icon name="check_circle" size={12} />
                {mappedCount} of {sourceColumnsForMapping.length} columns mapped
              </p>
            )}
          </div>
        )}

        {/* Hint when no target selected */}
        {!targetTable && (
          <div className="text-xs text-gray-400 text-center py-2">
            Select a target table to configure column mapping
          </div>
        )}
      </div>
    );
  };

  // ── Stage 4 Content (Preview) ─────────────────────────────────────────────

  const renderStage4 = () => {
    const connectorName = connectorConfig?.connectorId ?? connectorId;
    const authMethodName = activeAuthMethod?.name ?? "Default";

    // Build table summary from selected tables
    const selectedTableDetails = allTables
      .filter((t) => selectedTables.includes(t.id))
      .map((t) => {
        const colCount = selectedColumns[t.id]?.length ?? 0;
        return { name: t.name, columnCount: colCount };
      });

    const totalColumns = selectedTableDetails.reduce((sum, t) => sum + t.columnCount, 0);

    return (
      <div className="space-y-4">
        {/* Header */}
        <h3 className="text-sm font-semibold text-gray-800">Configuration Summary</h3>

        {/* Connector Info */}
        <div className="border border-gray-200 rounded p-3 space-y-2">
          <div className="text-xs font-medium text-gray-500 uppercase tracking-wide">
            Connection
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-700">Connector</span>
            <span className="text-sm font-medium text-gray-900 capitalize">{connectorName}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-700">Auth Method</span>
            <span className="text-sm font-medium text-gray-900">{authMethodName}</span>
          </div>
        </div>

        {/* Selected Tables */}
        <div className="border border-gray-200 rounded p-3 space-y-2">
          <div className="text-xs font-medium text-gray-500 uppercase tracking-wide">
            Selected Tables
          </div>
          {selectedTableDetails.length === 0 ? (
            <div className="text-xs text-gray-400">No tables selected</div>
          ) : (
            <div className="space-y-1">
              {selectedTableDetails.map((t) => (
                <div key={t.name} className="flex items-center justify-between">
                  <span className="text-sm text-gray-700 flex items-center gap-1.5">
                    <Icon name="table_chart" size={14} className="text-blue-500" />
                    {t.name}
                  </span>
                  <span className="text-xs text-gray-500">
                    {t.columnCount} column{t.columnCount !== 1 ? "s" : ""}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Total Summary */}
        <div className="flex items-center justify-between px-3 py-2 bg-blue-50 border border-blue-200 rounded">
          <span className="text-xs font-medium text-blue-700">Source</span>
          <span className="text-xs font-medium text-blue-900">
            {selectedTableDetails.length} table{selectedTableDetails.length !== 1 ? "s" : ""}, {totalColumns} column{totalColumns !== 1 ? "s" : ""}
          </span>
        </div>

        {/* Target & Mapping Info */}
        <div className="border border-gray-200 rounded p-3 space-y-2">
          <div className="text-xs font-medium text-gray-500 uppercase tracking-wide">
            Target & Mapping
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-700">Target Table</span>
            <span className="text-sm font-medium text-gray-900">
              {targetTable || "Not selected"}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-700">Mapped Columns</span>
            <span className="text-sm font-medium text-gray-900">
              {(() => {
                const storeMappings = useWorkspaceStore.getState().columnMappings;
                const mapped = storeMappings.filter((m) => m.mapped).length;
                return mapped > 0
                  ? `${mapped} of ${totalColumns} columns mapped`
                  : "No columns mapped";
              })()}
            </span>
          </div>
        </div>
      </div>
    );
  };

  // ── Confirm Handler ─────────────────────────────────────────────────────────

  const handleConfirm = useCallback(() => {
    onFieldChange("connectionAuth", authConfig);
    onFieldChange("selectedTables", selectedTables);
    onFieldChange("selectedColumns", selectedColumns);
    onFieldChange("targetTable", targetTable);
    // Save column mappings from workspace store
    const currentMappings = useWorkspaceStore.getState().columnMappings;
    onFieldChange("columnMappings", currentMappings.filter((m) => m.mapped));
    onFieldChange("wizardCompleted", true);
  }, [onFieldChange, authConfig, selectedTables, selectedColumns, targetTable]);

  // ── Main Render ───────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col h-full">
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
                if (stage.id < currentStage) setCurrentStage(stage.id);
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
        {currentStage === 3 && renderStage3()}
        {currentStage === 4 && renderStage4()}
      </div>

      {/* Navigation */}
      <div className="flex items-center justify-between px-4 py-3 border-t border-gray-200">
        <button
          type="button"
          onClick={() => setCurrentStage((s) => Math.max(1, s - 1) as 1 | 2 | 3 | 4)}
          disabled={currentStage === 1}
          className="px-3 py-1.5 text-sm text-gray-600 border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Back
        </button>
        {currentStage < 4 ? (
          <button
            type="button"
            onClick={() => {
              if (currentStage === 1) {
                handleNextFromStage1();
              } else {
                setCurrentStage((s) => Math.min(4, s + 1) as 1 | 2 | 3 | 4);
              }
            }}
            className="px-3 py-1.5 text-sm text-white bg-blue-600 rounded hover:bg-blue-700"
          >
            Next
          </button>
        ) : (
          <button
            type="button"
            onClick={handleConfirm}
            className="px-3 py-1.5 text-sm text-white bg-green-600 rounded hover:bg-green-700"
          >
            Confirm
          </button>
        )}
      </div>
    </div>
  );
}
