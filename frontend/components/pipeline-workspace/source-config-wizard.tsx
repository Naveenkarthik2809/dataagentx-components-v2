"use client";

import React, { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { Icon } from "@/components/ui/icon";
import { useConnectorsStore } from "@/stores/connectors-store";
import { useDataSourcesStore } from "@/stores/data-sources-store";
import type { Source } from "@/lib/mock/generators";
import { useConnectionIntrospectionStore } from "@/stores/connection-introspection-store";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import {
  DynamicFormRenderer,
  type DynamicFormRendererHandle,
} from "@/components/data/connection-wizard/dynamic-form-renderer";
import type { AuthField } from "@/lib/mock/generators/connection-wizard";
import { WorkspaceModal, ModalCancelButton, ModalPrimaryButton } from "@/components/pipeline-workspace/workspace-modal";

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
  { id: 3, label: "Configure", icon: "settings" },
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



  // ── Local State ─────────────────────────────────────────────────────────
  const [stage, setStage] = useState<1 | 2 | 3 | 4>(() => {
    // If wizard was already completed, start at stage 2 (table selection) so user sees saved config
    if (currentConfig.wizardCompleted) return 2;
    return 1;
  });
  const [authConfig, setAuthConfig] = useState<Record<string, unknown>>(
    (currentConfig.authConfig as Record<string, unknown>) ?? {},
  );
  const [selectedMethodId, setSelectedMethodId] = useState<string>("");
  const [selectedTables, setSelectedTables] = useState<string[]>(
    (currentConfig.selectedTables as string[]) ?? [],
  );
  const [expandedSchemas, setExpandedSchemas] = useState<Set<string>>(new Set());
  const [showExistingConnections, setShowExistingConnections] = useState(true);
  const [selectedConnectionId, setSelectedConnectionId] = useState<string | null>(
    (currentConfig.connectionId as string) || null
  );
  // Track whether the user is using an existing connection vs configuring a new one.
  // When true, the "configure new" form fields should NOT display the authConfig values.
  const [usingExistingConnection, setUsingExistingConnection] = useState<boolean>(
    !!(currentConfig.connectionId)
  );
  const [schemaData, setSchemaData] = useState<SchemaEntry[]>([]);
  const [columnPickerOpen, setColumnPickerOpen] = useState(false);
  const [pickerSelectedCols, setPickerSelectedCols] = useState<string[]>([]);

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



  // ── Handlers ────────────────────────────────────────────────────────────
  const handleSelectExistingConnection = useCallback(
    (ds: (typeof dataSources)[number]) => {
      const dsAny = ds as unknown as Record<string, unknown>;
      const existingAuth = (dsAny.auth_config as Record<string, unknown>) ?? {};
      // Store auth separately for schema discovery, but keep form-visible authConfig empty
      // so "configure new" fields do not get auto-filled when navigating back to step 1.
      setAuthConfig(existingAuth);
      setSelectedConnectionId(ds.id);
      setUsingExistingConnection(true);
      setShowExistingConnections(true);
      onFieldChange("connectionId", ds.id);
      onFieldChange("authConfig", undefined);
      setStage(2);
    },
    [onFieldChange],
  );

  const handleAuthFormChange = useCallback(
    (values: Record<string, unknown>) => {
      setAuthConfig(values);
      // User is manually configuring — no longer using an existing connection
      setUsingExistingConnection(false);
      setSelectedConnectionId(null);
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



  const handleSave = useCallback(async () => {
    // Auto-persist as a DataSource so backend can find it via connection_id
    const existingId = currentConfig.connectionId as string | undefined;
    if (!existingId && Object.keys(authConfig).length > 0) {
      const payload = {
        connector_slug: connectorId,
        name: `${matchedConnector?.name ?? connectorId} Connection`,
        auth_config: authConfig,
        objects: selectedTables.map((t) => ({ name: t, type: "table" })),
        status: "active",
        direction: "source",
      };
      const created = await useDataSourcesStore.getState().create(payload as Partial<Source>);
      if (created?.id) {
        onFieldChange("connectionId", created.id);
      }
    }

    // Only store authConfig inline if there's NO connection ID reference.
    // When a connection is selected, credentials live in the data_sources table,
    // resolved at runtime via connectionId — not stored in node config.
    if (!currentConfig.connectionId) {
      onFieldChange("authConfig", authConfig);
    }

    onFieldChange("selectedTables", selectedTables);
    onFieldChange("configComplete", true);
    onFieldChange("wizardCompleted", true);

    // Store source table details (schema, table name, columns) for the first matched table
    if (selectedTables.length > 0 && schemaData.length > 0) {
      let saved = false;
      for (const schema of schemaData) {
        if (saved) break;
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
            saved = true;
            break;
          }
        }
      }
    }

    onFieldChange("nodeConfigured", true);
    useWorkspaceStore.getState().deselectAll();
  }, [onFieldChange, authConfig, selectedTables, schemaData, matchedConnector, connectorId, currentConfig.connectionId]);

  // ── Can Advance Logic ───────────────────────────────────────────────────
  const canAdvance = useMemo(() => {
    if (stage === 1) return Object.keys(authConfig).length > 0 || usingExistingConnection;
    if (stage === 2) return selectedTables.length > 0;
    return true;
  }, [stage, authConfig, selectedTables, usingExistingConnection]);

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
        {stage === 3 && renderConfigure()}
        {stage === 4 && renderPreview()}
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
                  {matchingDataSources.map((ds) => {
                    const isSelected = selectedConnectionId === ds.id;
                    return (
                      <button key={ds.id} type="button" onClick={() => handleSelectExistingConnection(ds)} className={`flex items-center gap-2 w-full px-3 py-2 transition-colors text-left ${isSelected ? "bg-primary/10 border-l-2 border-l-primary" : "hover:bg-surface-container-high border-l-2 border-l-transparent"}`}>
                        <Icon name="link" size={14} className={isSelected ? "text-primary shrink-0" : "text-on-surface-variant shrink-0"} />
                        <span className={`text-sm truncate flex-1 ${isSelected ? "text-primary font-medium" : "text-on-surface"}`}>{ds.name}</span>
                        {isSelected && <Icon name="check_circle" size={14} className="text-primary shrink-0" />}
                        <span className={`w-2 h-2 rounded-full shrink-0 ${ds.status === "healthy" ? "bg-green-500" : ds.status === "syncing" ? "bg-blue-500" : ds.status === "failed" ? "bg-red-500" : "bg-gray-400"}`} />
                      </button>
                    );
                  })}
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
          <DynamicFormRenderer key={`${connectorId}-${selectedMethodId}${usingExistingConnection ? "-existing" : ""}`} ref={formRef} fields={activeMethod.fields} onSubmit={handleAuthFormChange} defaultValues={usingExistingConnection ? undefined : authConfig} />
        )}

        <div className="pt-2">
          <div className="flex flex-nowrap items-center gap-3">
            <button type="button" onClick={handleTestConnection} disabled={testLoading || Object.keys(authConfig).length === 0} className="flex items-center gap-2 px-3 py-1.5 text-xs font-label border border-outline-variant text-on-surface hover:bg-surface-container-high disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0 whitespace-nowrap">
              {testLoading ? <Icon name="sync" size={14} className="animate-spin" /> : <Icon name="cable" size={14} />}
              <span>{testLoading ? "Testing..." : "Test Connection"}</span>
            </button>
            {testResult && !testLoading && (
              <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${testResult.success ? "text-green-700" : "text-red-700"}`}>
                <Icon name={testResult.success ? "check_circle" : "error"} size={14} className="shrink-0" />
                {testResult.success ? `Connected (${testResult.latency_ms}ms)` : testResult.message}
              </span>
            )}
            {testError && !testLoading && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 whitespace-nowrap">
                <Icon name="error" size={14} className="shrink-0" />
                {testError}
              </span>
            )}
          </div>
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

  // ── Stage 3: Preview ──────────────────────────────────────────────────
  function renderConfigure() {
    const loadType = (currentConfig.loadType as string) ?? "full_load";
    const mode = (currentConfig.mode as string) ?? "basic";
    const dataSelection = (currentConfig.dataSelection as string) ?? "";
    const dataSourceFilter = (currentConfig.dataSourceFilter as string) ?? "";
    const combineFilters = (currentConfig.combineFilters as string) ?? "and";
    const rowLimit = (currentConfig.rowLimit as string) ?? "";
    const sqlQuery = (currentConfig.sqlQuery as string) ?? "";
    const isBasic = mode === "basic";

    // Derive columns from the tables selected in step 2
    // selectedTables contains IDs like "schema.table" or just table IDs
    const columnsForTable: SchemaColumn[] = [];
    for (const schema of schemaData) {
      for (const table of schema.tables) {
        if (selectedTables.includes(table.id)) {
          for (const col of table.columns) {
            if (!columnsForTable.some((c) => c.name === col.name)) {
              columnsForTable.push(col);
            }
          }
        }
      }
    }

    const SelectRow = ({ value, onChange, disabled, placeholder, children }: {
      value: string; onChange: (v: string) => void; disabled?: boolean;
      placeholder: string; children: React.ReactNode;
    }) => (
      <div className="relative">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          className="w-full appearance-none border border-outline-variant bg-surface-container-lowest px-3 py-2 pr-8 text-sm text-on-surface focus:border-primary focus:outline-none disabled:opacity-50"
        >
          <option value="">{placeholder}</option>
          {children}
        </select>
        <Icon name="expand_more" size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant" />
      </div>
    );

    return (
      <div className="space-y-4">
        {/* Load Type */}
        <div className="space-y-1.5">
          <label className="block text-xs font-label uppercase tracking-widest text-on-surface-variant">Load Type</label>
          <SelectRow value={loadType} onChange={(v) => onFieldChange("loadType", v)} placeholder="">
            <option value="full_load">Full Load</option>
            <option value="incremental">Incremental</option>
          </SelectRow>
        </div>

        {/* Mode */}
        <div className="space-y-1.5">
          <label className="block text-xs font-label uppercase tracking-widest text-on-surface-variant">Mode</label>
          <SelectRow value={mode} onChange={(v) => { onFieldChange("mode", v); }} placeholder="">
            <option value="basic">Basic</option>
            <option value="advanced">Advanced</option>
          </SelectRow>
        </div>

        {isBasic ? (
          <>
            {/* Data Selection — clickable column picker */}
            <div className="space-y-1.5">
              <label className="block text-xs font-label uppercase tracking-widest text-on-surface-variant">Data Selection</label>
              <div className="relative">
                <input
                  type="text"
                  value={dataSelection || (columnsForTable.length > 0 ? columnsForTable.map((c) => c.name).join(", ") : "")}
                  readOnly
                  placeholder={columnsForTable.length > 0 ? "Click ⚙ to select columns" : "Select tables in step 2 first"}
                  onClick={() => {
                    if (columnsForTable.length > 0) {
                      // Initialize picker with currently selected columns
                      const current = dataSelection ? dataSelection.split(",").map((s) => s.trim()).filter(Boolean) : columnsForTable.map((c) => c.name);
                      setPickerSelectedCols(current);
                      setColumnPickerOpen(true);
                    }
                  }}
                  className="w-full border border-outline-variant bg-surface-container-lowest px-3 py-2 pr-8 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (columnsForTable.length > 0) {
                      const current = dataSelection ? dataSelection.split(",").map((s) => s.trim()).filter(Boolean) : columnsForTable.map((c) => c.name);
                      setPickerSelectedCols(current);
                      setColumnPickerOpen(true);
                    }
                  }}
                  disabled={columnsForTable.length === 0}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-primary transition-colors disabled:opacity-30"
                  aria-label="Select columns"
                >
                  <Icon name="settings" size={14} />
                </button>
              </div>
            </div>

            {/* Column Picker — uses WorkspaceModal (createPortal) so overlay covers the full viewport */}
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
                  <ModalPrimaryButton
                    onClick={() => {
                      const selection = pickerSelectedCols.length === columnsForTable.length
                        ? ""
                        : pickerSelectedCols.join(", ");
                      onFieldChange("dataSelection", selection);
                      setColumnPickerOpen(false);
                    }}
                  >
                    Apply
                  </ModalPrimaryButton>
                </>
              }
            >
              <div className="flex-1 overflow-y-auto px-4 py-3 space-y-1">
                {/* Select all / deselect all */}
                <div className="flex items-center gap-3 pb-2 border-b border-gray-100 mb-2">
                  <input
                    type="checkbox"
                    id="src-col-select-all"
                    checked={pickerSelectedCols.length === columnsForTable.length}
                    onChange={(e) => setPickerSelectedCols(e.target.checked ? columnsForTable.map((c) => c.name) : [])}
                    className="w-4 h-4 accent-primary"
                  />
                  <label htmlFor="src-col-select-all" className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider cursor-pointer">
                    {pickerSelectedCols.length === columnsForTable.length ? "Deselect All" : "Select All"}
                  </label>
                  <span className="ml-auto text-xs text-on-surface-variant">{pickerSelectedCols.length}/{columnsForTable.length} selected</span>
                </div>
                {columnsForTable.map((col) => (
                  <label key={col.name} className="flex items-center gap-3 px-2 py-1.5 hover:bg-surface-container-low rounded cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pickerSelectedCols.includes(col.name)}
                      onChange={(e) => setPickerSelectedCols((prev) =>
                        e.target.checked ? [...prev, col.name] : prev.filter((n) => n !== col.name)
                      )}
                      className="w-4 h-4 accent-primary shrink-0"
                    />
                    <span className="text-sm text-on-surface flex-1">{col.name}</span>
                    <span className="text-xs text-on-surface-variant font-mono shrink-0">{col.type}</span>
                  </label>
                ))}
              </div>
            </WorkspaceModal>

            {/* Data Source Filter */}
            <div className="space-y-1.5">
              <label className="block text-xs font-label uppercase tracking-widest text-on-surface-variant">
                Data Source Filter <span className="normal-case text-on-surface-variant/60">(optional)</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={dataSourceFilter}
                  readOnly
                  placeholder="Click ⚙ to configure"
                  className="w-full border border-outline-variant bg-surface-container-lowest px-3 py-2 pr-8 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none cursor-pointer"
                  onClick={() => {
                    // Persist columns so FilterBuilderPanel can populate its Column dropdown
                    if (columnsForTable.length > 0) {
                      onFieldChange("tableColumns", columnsForTable.map((c) => ({ name: c.name, type: c.type })));
                    }
                    useWorkspaceStore.getState().setFilterBuilderOpen(true);
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (columnsForTable.length > 0) {
                      onFieldChange("tableColumns", columnsForTable.map((c) => ({ name: c.name, type: c.type })));
                    }
                    useWorkspaceStore.getState().setFilterBuilderOpen(true);
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-primary transition-colors"
                  aria-label="Open filter builder"
                >
                  <Icon name="settings" size={14} />
                </button>
              </div>
            </div>

            {/* Combine Filters */}
            <div className="space-y-1.5">
              <label className="block text-xs font-label uppercase tracking-widest text-on-surface-variant">
                Combine Filters <span className="normal-case text-on-surface-variant/60">(optional)</span>
              </label>
              <SelectRow value={combineFilters} onChange={(v) => onFieldChange("combineFilters", v)} placeholder="">
                <option value="and">And</option>
                <option value="or">Or</option>
              </SelectRow>
            </div>

            {/* Row Limit */}
            <div className="space-y-1.5">
              <label className="block text-xs font-label uppercase tracking-widest text-on-surface-variant">
                Row Limit <span className="normal-case text-on-surface-variant/60">(optional)</span>
              </label>
              <div className="relative">
                <input
                  type="number"
                  value={rowLimit}
                  onChange={(e) => onFieldChange("rowLimit", e.target.value)}
                  placeholder="e.g. 10000"
                  min={1}
                  className="w-full border border-outline-variant bg-surface-container-lowest px-3 py-2 pr-8 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none"
                />
                <Icon name="edit" size={14} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant" />
              </div>
            </div>
          </>
        ) : (
          /* Advanced — SQL Query */
          <div className="space-y-1.5">
            <label className="block text-xs font-label uppercase tracking-widest text-on-surface-variant">SQL Query</label>
            <div className="relative">
              <textarea
                value={sqlQuery}
                onChange={(e) => onFieldChange("sqlQuery", e.target.value)}
                placeholder="SELECT * FROM schema.table WHERE ..."
                rows={6}
                className="w-full border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none resize-none font-mono"
              />
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── Stage 4: Preview ────────────────────────────────────────────────────
  function renderPreview() {
    const selectedTableDetails: SchemaTable[] = [];
    for (const schema of schemaData) {
      for (const table of schema.tables) {
        if (selectedTables.includes(table.id)) {
          selectedTableDetails.push(table);
        }
      }
    }

    const loadType = (currentConfig.loadType as string) ?? "full_load";
    const mode = (currentConfig.mode as string) ?? "basic";
    const bridgeSchema = (currentConfig.bridgeSchema as string) ?? "";
    const dataSource = (currentConfig.dataSource as string) ?? "";
    const sqlQuery = (currentConfig.sqlQuery as string) ?? "";

    return (
      <div className="space-y-4">
        {/* Configuration summary */}
        <div className="space-y-2">
          <h3 className="text-xs font-label uppercase tracking-widest text-on-surface-variant">Summary</h3>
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
            <div className="flex items-center justify-between px-3 py-2">
              <span className="text-xs text-on-surface-variant">Load Type</span>
              <span className="text-sm text-on-surface">{loadType === "full_load" ? "Full Load" : "Incremental"}</span>
            </div>
            <div className="flex items-center justify-between px-3 py-2">
              <span className="text-xs text-on-surface-variant">Mode</span>
              <span className="text-sm text-on-surface capitalize">{mode}</span>
            </div>
            {mode === "basic" && bridgeSchema && (
              <div className="flex items-center justify-between px-3 py-2">
                <span className="text-xs text-on-surface-variant">Schema</span>
                <span className="text-sm font-mono text-on-surface">{bridgeSchema}</span>
              </div>
            )}
            {mode === "basic" && dataSource && (
              <div className="flex items-center justify-between px-3 py-2">
                <span className="text-xs text-on-surface-variant">Data Source</span>
                <span className="text-sm font-mono text-on-surface">{dataSource}</span>
              </div>
            )}
            {mode === "advanced" && sqlQuery && (
              <div className="px-3 py-2 space-y-1">
                <span className="text-xs text-on-surface-variant">SQL Query</span>
                <pre className="mt-1 text-xs font-mono text-on-surface bg-surface-container-high px-2 py-1.5 overflow-x-auto whitespace-pre-wrap">{sqlQuery}</pre>
              </div>
            )}
          </div>
        </div>

        {/* Selected tables */}
        {selectedTableDetails.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-xs font-label uppercase tracking-widest text-on-surface-variant">Selected Tables</h3>
            <div className="border border-outline-variant max-h-[300px] overflow-y-auto divide-y divide-outline-variant">
              {selectedTableDetails.map((table) => (
                <div key={table.id} className="px-3 py-2">
                  <div className="flex items-center gap-2 mb-1">
                    <Icon name="table_chart" size={14} className="text-primary" />
                    <span className="text-sm text-on-surface font-medium">{table.name}</span>
                    <span className="text-xs text-on-surface-variant ml-auto">{table.columns.length} col{table.columns.length !== 1 ? "s" : ""}</span>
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
