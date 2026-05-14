"use client";

import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { Icon } from "@/components/ui/icon";
import { useConnectorsStore } from "@/stores/connectors-store";
import { useDataSourcesStore } from "@/stores/data-sources-store";
import { useConnectionIntrospectionStore } from "@/stores/connection-introspection-store";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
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
  id: 1 | 2 | 3;
  label: string;
  icon: string;
}

// ── Constants ───────────────────────────────────────────────────────────────

const STAGES: WizardStage[] = [
  { id: 1, label: "Configure Auth", icon: "lock" },
  { id: 2, label: "Discover Schemas", icon: "schema" },
  { id: 3, label: "Preview", icon: "preview" },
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

  // ── Local State ─────────────────────────────────────────────────────────
  const [stage, setStage] = useState<1 | 2 | 3>(1);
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

  // Find auth methods from the connector catalog's capabilities (real API data)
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

  // Auto-select first auth method if none selected
  useEffect(() => {
    if (authMethods.length > 0 && !selectedMethodId) {
      setSelectedMethodId(authMethods[0].id);
    }
  }, [authMethods, selectedMethodId]);

  const activeMethod = useMemo(
    () => authMethods.find((m) => m.id === selectedMethodId) ?? null,
    [authMethods, selectedMethodId],
  );

  // ── Matching Data Sources (existing connections) ────────────────────────
  const matchingDataSources = useMemo(() => {
    if (!connectorId) return [];
    const slug = connectorId.toLowerCase();
    return dataSources.filter((ds) => {
      const dsType = ((ds as Record<string, unknown>).type as string) ?? "";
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

  // ── Handlers ────────────────────────────────────────────────────────────
  const handleSelectExistingConnection = useCallback(
    (ds: (typeof dataSources)[number]) => {
      const dsAny = ds as Record<string, unknown>;
      const existingAuth = (dsAny.auth_config as Record<string, unknown>) ?? {};
      setAuthConfig(existingAuth);
      onFieldChange("connectionId", ds.id);
      onFieldChange("authConfig", existingAuth);
      // Auto-advance to stage 2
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
    // Use the connector's slug for the introspection API
    const slug = (matchedConnector as unknown as { slug?: string })?.slug
      ?? connectorId.toLowerCase();
    await fetchFullMetadata(slug, authConfig);
  }, [fetchFullMetadata, resetIntrospection, connectorId, matchedConnector, authConfig]);

  // Fetch metadata when entering stage 2
  useEffect(() => {
    if (stage === 2 && Object.keys(authConfig).length > 0) {
      handleFetchMetadata();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  const handleToggleTable = useCallback(
    (tableId: string) => {
      setSelectedTables((prev) => {
        const next = prev.includes(tableId)
          ? prev.filter((id) => id !== tableId)
          : [...prev, tableId];
        onFieldChange("selectedTables", next);
        return next;
      });
    },
    [onFieldChange],
  );

  const handleToggleSchema = useCallback((schemaName: string) => {
    setExpandedSchemas((prev) => {
      const next = new Set(prev);
      if (next.has(schemaName)) {
        next.delete(schemaName);
      } else {
        next.add(schemaName);
      }
      return next;
    });
  }, []);

  const handleSave = useCallback(() => {
    // Save all config to the node
    onFieldChange("authConfig", authConfig);
    onFieldChange("selectedTables", selectedTables);
    onFieldChange("configComplete", true);

    // If a table is selected, store table details in node config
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

    // Close the config sidebar
    useWorkspaceStore.getState().deselectAll();
  }, [onFieldChange, authConfig, selectedTables, schemaData, matchedConnector, connectorId]);

  // ── Can Advance Logic ───────────────────────────────────────────────────
  const canAdvance = useMemo(() => {
    if (stage === 1) {
      return Object.keys(authConfig).length > 0;
    }
    if (stage === 2) {
      return selectedTables.length > 0;
    }
    return true;
  }, [stage, authConfig, selectedTables]);

  // ── Render ──────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col h-full">
      {/* Step Indicator */}
      <div className="flex items-center gap-1 px-4 py-3 border-b border-outline-variant bg-surface-container-lowest">
        {STAGES.map((s, idx) => {
          const isActive = s.id === stage;
          const isCompleted = s.id < stage;
          return (
            <div key={s.id} className="flex items-center gap-1">
              {idx > 0 && (
                <div
                  className={`w-4 h-px ${
                    isCompleted ? "bg-primary" : "bg-outline-variant"
                  }`}
                />
              )}
              <button
                type="button"
                onClick={() => {
                  if (isCompleted) setStage(s.id);
                }}
                disabled={!isCompleted && !isActive}
                className={`flex items-center gap-1.5 px-2 py-1 text-xs font-label transition-colors ${
                  isActive
                    ? "text-primary bg-primary-container"
                    : isCompleted
                      ? "text-primary cursor-pointer hover:bg-surface-container-high"
                      : "text-on-surface-variant opacity-50"
                }`}
              >
                <Icon
                  name={isCompleted ? "check_circle" : s.icon}
                  size={14}
                  className={isCompleted ? "text-primary" : undefined}
                />
                <span>{s.label}</span>
              </button>
            </div>
          );
        })}
      </div>

      {/* Stage Content */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
        {stage === 1 && renderStage1()}
        {stage === 2 && renderStage2()}
        {stage === 3 && renderStage3()}
      </div>

      {/* Navigation Footer */}
      <div className="flex items-center justify-between px-4 py-3 border-t border-outline-variant bg-surface-container-lowest">
        <button
          type="button"
          onClick={() => setStage((prev) => (prev > 1 ? ((prev - 1) as 1 | 2 | 3) : prev))}
          disabled={stage === 1}
          className="px-3 py-1.5 text-xs font-label text-on-surface-variant border border-outline-variant hover:bg-surface-container-high disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
        >
          Back
        </button>
        {stage < 3 ? (
          <button
            type="button"
            onClick={() => setStage((prev) => (prev < 3 ? ((prev + 1) as 1 | 2 | 3) : prev))}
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
          <p className="text-sm text-on-surface-variant">
            Configuration not available for this connector.
          </p>
        </div>
      );
    }

    return (
      <div className="space-y-4">
        {/* Select Existing Connection */}
        <div className="border border-outline-variant">
          <button
            type="button"
            onClick={() => setShowExistingConnections((v) => !v)}
            className="flex items-center justify-between w-full px-3 py-2 hover:bg-surface-container-high transition-colors"
          >
            <span className="text-xs font-label uppercase tracking-widest text-on-surface-variant">
              Select Existing Connection
            </span>
            <Icon
              name={showExistingConnections ? "expand_less" : "expand_more"}
              size={16}
              className="text-on-surface-variant"
            />
          </button>
          {showExistingConnections && (
            <div className="border-t border-outline-variant">
              {matchingDataSources.length === 0 ? (
                <p className="px-3 py-2 text-xs text-on-surface-variant">
                  No existing connections found.
                </p>
              ) : (
                <div className="max-h-32 overflow-y-auto">
                  {matchingDataSources.map((ds) => (
                    <button
                      key={ds.id}
                      type="button"
                      onClick={() => handleSelectExistingConnection(ds)}
                      className="flex items-center gap-2 w-full px-3 py-2 hover:bg-surface-container-high transition-colors text-left"
                    >
                      <Icon name="link" size={14} className="text-primary shrink-0" />
                      <span className="text-sm text-on-surface truncate flex-1">
                        {ds.name}
                      </span>
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          ds.status === "healthy"
                            ? "bg-green-500"
                            : ds.status === "syncing"
                              ? "bg-blue-500"
                              : ds.status === "failed"
                                ? "bg-red-500"
                                : "bg-gray-400"
                        }`}
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Divider */}
        <div className="flex items-center gap-2">
          <div className="flex-1 h-px bg-outline-variant" />
          <span className="text-xs text-on-surface-variant font-label">or configure new</span>
          <div className="flex-1 h-px bg-outline-variant" />
        </div>

        {/* Auth Method Selector */}
        {authMethods.length > 1 && (
          <div>
            <label className="block text-xs font-label uppercase tracking-widest text-on-surface-variant mb-1">
              Auth Method
            </label>
            <select
              value={selectedMethodId}
              onChange={(e) => {
                setSelectedMethodId(e.target.value);
                setAuthConfig({});
              }}
              className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            >
              {authMethods.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            {activeMethod?.description && (
              <p className="mt-1 text-xs text-on-surface-variant">
                {activeMethod.description}
              </p>
            )}
          </div>
        )}

        {/* Dynamic Auth Form */}
        {activeMethod && (
          <DynamicFormRenderer
            key={`${connectorId}-${selectedMethodId}`}
            ref={formRef}
            fields={activeMethod.fields}
            onSubmit={handleAuthFormChange}
            defaultValues={authConfig}
          />
        )}

        {/* Test Connection */}
        <div className="pt-2 space-y-2">
          <button
            type="button"
            onClick={handleTestConnection}
            disabled={testLoading || Object.keys(authConfig).length === 0}
            className="flex items-center gap-2 px-3 py-1.5 text-xs font-label border border-outline-variant text-on-surface hover:bg-surface-container-high disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            {testLoading ? (
              <Icon name="sync" size={14} className="animate-spin" />
            ) : (
              <Icon name="cable" size={14} />
            )}
            <span>Test Connection</span>
          </button>

          {testResult && (
            <div
              className={`flex items-center gap-2 px-3 py-2 text-xs ${
                testResult.success
                  ? "bg-green-50 text-green-800 dark:bg-green-900/20 dark:text-green-300"
                  : "bg-red-50 text-red-800 dark:bg-red-900/20 dark:text-red-300"
              }`}
            >
              <Icon
                name={testResult.success ? "check_circle" : "error"}
                size={14}
              />
              <span>
                {testResult.success
                  ? `Connected (${testResult.latency_ms}ms)`
                  : testResult.message}
              </span>
            </div>
          )}

          {testError && (
            <div className="flex items-center gap-2 px-3 py-2 text-xs bg-red-50 text-red-800 dark:bg-red-900/20 dark:text-red-300">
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
    // Loading
    if (fullMetadataLoading) {
      return (
        <div className="flex flex-col items-center justify-center py-8">
          <Icon name="sync" size={24} className="text-on-surface-variant animate-spin mb-2" />
          <p className="text-sm text-on-surface-variant">Discovering schemas…</p>
        </div>
      );
    }

    // Error
    if (fullMetadataError) {
      return (
        <div className="flex flex-col items-center justify-center py-8 text-center space-y-2">
          <Icon name="error" size={24} className="text-error" />
          <p className="text-sm text-error">Failed to discover schemas</p>
          <p className="text-xs text-on-surface-variant">{fullMetadataError}</p>
          <button
            type="button"
            onClick={handleFetchMetadata}
            className="mt-2 px-3 py-1 text-xs font-label border border-outline-variant text-on-surface hover:bg-surface-container-high transition-colors"
          >
            Retry
          </button>
        </div>
      );
    }

    // Empty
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
        {/* Selected count */}
        <div className="flex items-center justify-between">
          <span className="text-xs font-label uppercase tracking-widest text-on-surface-variant">
            Schema Browser
          </span>
          <span className="text-xs text-primary font-label">
            {selectedTables.length} table{selectedTables.length !== 1 ? "s" : ""} selected
          </span>
        </div>

        {/* Schema Tree */}
        <div className="border border-outline-variant max-h-[400px] overflow-y-auto">
          {schemaData.map((schema) => (
            <div key={schema.name}>
              {/* Schema header */}
              <button
                type="button"
                onClick={() => handleToggleSchema(schema.name)}
                className="flex items-center gap-2 w-full px-3 py-2 hover:bg-surface-container-high transition-colors"
              >
                <Icon
                  name={expandedSchemas.has(schema.name) ? "expand_more" : "chevron_right"}
                  size={14}
                  className="text-on-surface-variant"
                />
                <Icon name="folder" size={14} className="text-primary" />
                <span className="text-sm text-on-surface font-medium">
                  {schema.name}
                </span>
                <span className="text-xs text-on-surface-variant ml-auto">
                  {schema.tables.length} table{schema.tables.length !== 1 ? "s" : ""}
                </span>
              </button>

              {/* Tables */}
              {expandedSchemas.has(schema.name) && (
                <div className="pl-6">
                  {schema.tables.map((table) => {
                    const isChecked = selectedTables.includes(table.id);
                    return (
                      <label
                        key={table.id}
                        className="flex items-center gap-2 px-3 py-1.5 hover:bg-surface-container-high transition-colors cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleToggleTable(table.id)}
                          className="w-3.5 h-3.5 accent-primary"
                        />
                        <Icon name="table_chart" size={14} className="text-on-surface-variant" />
                        <span className="text-sm text-on-surface truncate">
                          {table.name}
                        </span>
                        <span className="text-xs text-on-surface-variant ml-auto">
                          {table.columns.length} col{table.columns.length !== 1 ? "s" : ""}
                        </span>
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

  // ── Stage 3: Preview ────────────────────────────────────────────────────
  function renderStage3() {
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
        {/* Summary */}
        <div className="space-y-2">
          <h3 className="text-xs font-label uppercase tracking-widest text-on-surface-variant">
            Configuration Summary
          </h3>
          <div className="border border-outline-variant divide-y divide-outline-variant">
            <div className="flex items-center justify-between px-3 py-2">
              <span className="text-xs text-on-surface-variant">Connector</span>
              <span className="text-sm text-on-surface">
                {matchedConnector?.name ?? connectorId}
              </span>
            </div>
            <div className="flex items-center justify-between px-3 py-2">
              <span className="text-xs text-on-surface-variant">Auth Method</span>
              <span className="text-sm text-on-surface">
                {activeMethod?.name ?? "Existing Connection"}
              </span>
            </div>
            <div className="flex items-center justify-between px-3 py-2">
              <span className="text-xs text-on-surface-variant">Selected Tables</span>
              <span className="text-sm text-primary font-medium">
                {selectedTables.length}
              </span>
            </div>
          </div>
        </div>

        {/* Selected Tables List */}
        {selectedTableDetails.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-xs font-label uppercase tracking-widest text-on-surface-variant">
              Selected Tables
            </h3>
            <div className="border border-outline-variant max-h-[300px] overflow-y-auto divide-y divide-outline-variant">
              {selectedTableDetails.map((table) => (
                <div key={table.id} className="px-3 py-2">
                  <div className="flex items-center gap-2 mb-1">
                    <Icon name="table_chart" size={14} className="text-primary" />
                    <span className="text-sm text-on-surface font-medium">
                      {table.name}
                    </span>
                    <span className="text-xs text-on-surface-variant ml-auto">
                      {table.columns.length} column{table.columns.length !== 1 ? "s" : ""}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1 pl-5">
                    {table.columns.map((col) => (
                      <span
                        key={col.id}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 text-xs font-mono bg-surface-container-high text-on-surface-variant"
                      >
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
