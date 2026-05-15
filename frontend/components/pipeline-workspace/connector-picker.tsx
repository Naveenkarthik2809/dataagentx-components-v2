"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { Icon } from "@/components/ui/icon";
import { StatusBadge } from "@/components/ui/status-badge";
import type { StatusType } from "@/components/ui/status-badge";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { useConnectorsStore } from "@/stores/connectors-store";
import { useSemanticModelStore } from "@/stores/semantic-model-store";
import { useConnectionIntrospectionStore } from "@/stores/connection-introspection-store";
import { useDataSourcesStore } from "@/stores/data-sources-store";
import {
  DynamicFormRenderer,
  type DynamicFormRendererHandle,
} from "@/components/data/connection-wizard/dynamic-form-renderer";
import {
  DatabaseTreeBrowser,
  SelectedTablePreview,
  type SelectedTableInfo,
} from "./database-tree-browser";
import type { ConnectorDef } from "@/lib/pipeline-workspace/types";
import type { Connector } from "@/lib/mock/generators";

// ── Props ───────────────────────────────────────────────────────────────────

interface ConnectorPickerProps {
  mode: "source" | "target";
}

// ── Constants ───────────────────────────────────────────────────────────────

const categoryLabels: Record<ConnectorDef["category"], string> = {
  table: "Table Connectors",
  file: "File Connectors",
  "semantic-model": "Semantic Models",
};

const filterOptions: {
  value: "all" | "table" | "file" | "semantic-model";
  label: string;
}[] = [
  { value: "all", label: "All Types" },
  { value: "table", label: "Table" },
  { value: "file", label: "File" },
  { value: "semantic-model", label: "Semantic Models" },
];

const statusMap: Record<string, StatusType> = {
  ACTIVE: "healthy",
  DRAFT: "pending",
  active: "healthy",
  draft: "pending",
  deprecated: "failed",
  healthy: "healthy",
  syncing: "syncing",
  failed: "failed",
  paused: "stopped",
};

// ── Helpers ─────────────────────────────────────────────────────────────────

function mapConnectorCategory(
  category: string
): ConnectorDef["category"] {
  switch (category) {
    case "database":
    case "warehouse":
      return "table";
    case "file":
    case "streaming":
      return "file";
    case "saas":
    case "api":
      return "table";
    default:
      return "table";
  }
}

// ── Component ───────────────────────────────────────────────────────────────

export function ConnectorPicker({ mode }: ConnectorPickerProps) {
  // ── Stores ──────────────────────────────────────────────────────────────
  const { addNode, closeSidebar, nodes } = useWorkspaceStore();
  const connectorsStore = useConnectorsStore();
  const semanticModelStore = useSemanticModelStore();
  const dataSourcesStore = useDataSourcesStore();
  const introspectionStore = useConnectionIntrospectionStore();

  // ── Local State ─────────────────────────────────────────────────────────
  const [step, setStep] = useState(1);
  const [selectedConnector, setSelectedConnector] = useState<ConnectorDef | null>(null);
  const [selectedCatalogConnector, setSelectedCatalogConnector] = useState<
    (Connector & { capabilities?: { auth_methods?: Array<{ name: string; fields: Array<unknown> }> } }) | null
  >(null);
  const [filterCategory, setFilterCategory] = useState<"all" | "table" | "file" | "semantic-model">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTable, setSelectedTable] = useState<SelectedTableInfo | null>(null);
  const [alias, setAlias] = useState("");
  const [materialization, setMaterialization] = useState<"table" | "view" | "incremental" | "ephemeral">("table");
  const [targetSchema, setTargetSchema] = useState<"raw" | "staging" | "intermediate" | "marts">("staging");
  const [authConfig, setAuthConfig] = useState<Record<string, unknown>>({});
  const [selectedAuthMethod, setSelectedAuthMethod] = useState<string | null>(null);
  const [existingConnectionId, setExistingConnectionId] = useState<string | null>(null);
  const [existingConnectionsExpanded, setExistingConnectionsExpanded] = useState(false);

  const formRef = useRef<DynamicFormRendererHandle>(null);

  // ── Fetch on mount ──────────────────────────────────────────────────────
  useEffect(() => {
    if (!connectorsStore.initialized) {
      connectorsStore.fetch();
    }
  }, [connectorsStore]);

  useEffect(() => {
    if (semanticModelStore.data.length === 0 && !semanticModelStore.loading) {
      semanticModelStore.fetch();
    }
  }, [semanticModelStore]);

  useEffect(() => {
    dataSourcesStore.fetchIfStale();
  }, [dataSourcesStore]);

  // ── Derived: Connector definitions ──────────────────────────────────────
  const connectorDefs = useMemo<ConnectorDef[]>(() => {
    const fromCatalog: ConnectorDef[] = connectorsStore.data.map((c) => ({
      id: c.id,
      name: c.name,
      icon: c.icon,
      category: mapConnectorCategory(c.category),
    }));

    const fromSemanticModels: ConnectorDef[] = semanticModelStore.data.map((m) => ({
      id: m.id,
      name: m.name,
      icon: "hub",
      category: "semantic-model" as const,
    }));

    return [...fromCatalog, ...fromSemanticModels];
  }, [connectorsStore.data, semanticModelStore.data]);

  // ── Derived: Filtered & grouped connectors ──────────────────────────────
  const filteredConnectors = useMemo(() => {
    let items = connectorDefs;

    if (filterCategory !== "all") {
      items = items.filter((c) => c.category === filterCategory);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      items = items.filter((c) => c.name.toLowerCase().includes(q));
    }

    return items;
  }, [connectorDefs, filterCategory, searchQuery]);

  const groupedConnectors = useMemo(() => {
    const groups: Record<ConnectorDef["category"], ConnectorDef[]> = {
      table: [],
      file: [],
      "semantic-model": [],
    };
    for (const c of filteredConnectors) {
      groups[c.category].push(c);
    }
    return groups;
  }, [filteredConnectors]);

  // ── Derived: Auth methods from catalog connector ────────────────────────
  const authMethods = useMemo(() => {
    if (!selectedCatalogConnector?.capabilities?.auth_methods) return [];
    return selectedCatalogConnector.capabilities.auth_methods;
  }, [selectedCatalogConnector]);

  const activeAuthMethod = useMemo(() => {
    if (!authMethods.length) return null;
    if (selectedAuthMethod) {
      return authMethods.find((m) => m.name === selectedAuthMethod) ?? authMethods[0];
    }
    return authMethods[0];
  }, [authMethods, selectedAuthMethod]);

  // ── Derived: Existing connections matching selected connector ────────────
  const matchingDataSources = useMemo(() => {
    if (!selectedConnector) return [];
    return dataSourcesStore.data.filter((ds) => {
      const dsType = (ds.type || ds.connectorType || "").toLowerCase();
      const connName = selectedConnector.name.toLowerCase();
      return dsType.includes(connName) || connName.includes(dsType);
    });
  }, [dataSourcesStore.data, selectedConnector]);

  // ── canAdvance logic ────────────────────────────────────────────────────
  const canAdvance = useMemo(() => {
    switch (step) {
      case 1:
        return !!selectedConnector;
      case 2:
        return Object.keys(authConfig).length > 0 || !!existingConnectionId;
      case 3:
        if (selectedConnector?.category === "table") return !!selectedTable;
        return true;
      default:
        return true;
    }
  }, [step, selectedConnector, authConfig, existingConnectionId, selectedTable]);

  // ── Handlers ────────────────────────────────────────────────────────────
  const handleSelectConnector = (connector: ConnectorDef) => {
    setSelectedConnector(connector);
    setSelectedTable(null);
    setAuthConfig({});
    setSelectedAuthMethod(null);
    setExistingConnectionId(null);
    setExistingConnectionsExpanded(false);

    // Find the full catalog entry
    const catalogEntry = connectorsStore.data.find(
      (c) => c.name === connector.name || c.id === connector.id
    );
    setSelectedCatalogConnector(
      catalogEntry
        ? (catalogEntry as Connector & { capabilities?: { auth_methods?: Array<{ name: string; fields: Array<unknown> }> } })
        : null
    );

    // For semantic models, skip to preview
    if (connector.category === "semantic-model") {
      setStep(4);
    }
  };

  const handleSelectExistingConnection = (ds: (typeof dataSourcesStore.data)[number]) => {
    setExistingConnectionId(ds.id);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const dsAny = ds as any;
    if (dsAny.auth_config && typeof dsAny.auth_config === "object") {
      setAuthConfig(dsAny.auth_config as Record<string, unknown>);
    } else {
      // Build a minimal auth config from the data source name
      setAuthConfig({ connection_name: ds.name, source_id: ds.id });
    }
    setStep(3);
  };

  const handleNext = () => {
    if (step < 4 && canAdvance) {
      // Semantic models skip step 2 and 3
      if (selectedConnector?.category === "semantic-model") {
        setStep(4);
        return;
      }
      setStep(step + 1);
    }
  };

  const handleBack = () => {
    if (step > 1) {
      // Semantic models go back to step 1
      if (selectedConnector?.category === "semantic-model" && step === 4) {
        setStep(1);
        return;
      }
      setStep(step - 1);
    }
  };

  const handleConfirm = () => {
    if (!selectedConnector) return;

    // Calculate position
    const sourceNodes = nodes.filter((n) => n.type === "source" || n.type === "source-table");
    const targetNodes = nodes.filter((n) => n.type === "model" || n.type === "destination");
    const allNodes = nodes;

    let position: { x: number; y: number };

    if (mode === "source") {
      const maxY = sourceNodes.length > 0
        ? Math.max(...sourceNodes.map((n) => n.position.y + n.height))
        : 80;
      position = { x: 80, y: sourceNodes.length > 0 ? maxY + 80 : 80 };
    } else {
      const maxX = allNodes.length > 0
        ? Math.max(...allNodes.map((n) => n.position.x + n.width))
        : 400;
      const ys = allNodes.map((n) => n.position.y);
      const midY = ys.length > 0
        ? (Math.min(...ys) + Math.max(...ys)) / 2
        : 200;
      position = { x: maxX + 40, y: midY };
    }

    // Build config
    const connectorSlug = (selectedCatalogConnector as unknown as { slug?: string })?.slug
      ?? selectedConnector.name.toLowerCase();

    const config: Record<string, unknown> = {
      connector: connectorSlug,
      connectorName: selectedConnector.name,
      authConfig,
    };

    if (existingConnectionId) {
      config.connectionId = existingConnectionId;
    }

    if (selectedTable) {
      config.database = selectedTable.db;
      config.schema = selectedTable.schema;
      config.table = selectedTable.table.name;
      config.columns = selectedTable.table.columns;
    }

    if (selectedConnector.category === "semantic-model") {
      const model = semanticModelStore.data.find((m) => m.id === selectedConnector.id);
      if (model) {
        config.semanticModelId = model.id;
        config.semanticModelName = model.name;
        config.semanticModelVersion = model.version;
      }
    }

    if (mode === "target") {
      config.targetSchema = targetSchema;
      config.materialization = materialization;
      config.nodeMode = "input-only";
    }

    // Determine node type and label
    let nodeType: Parameters<typeof addNode>[0];
    let label: string;

    if (selectedConnector.category === "semantic-model") {
      nodeType = "semantic-model";
      label = alias || selectedConnector.name;
    } else if (mode === "source") {
      nodeType = "source-table";
      label = alias || selectedTable?.table.name || selectedConnector.name;
    } else {
      nodeType = "model";
      label = alias || selectedTable?.table.name || selectedConnector.name;
    }

    addNode(nodeType, position, label, config);
    closeSidebar();
  };

  // ── Render ───────────────────────────────────────────────────────────────
  const isLoading = connectorsStore.loading || semanticModelStore.loading;

  return (
    <div className="flex flex-col h-full bg-surface-container-lowest">
      {/* Header */}
      <div className="px-4 py-3 border-b border-outline-variant">
        <div className="flex items-center justify-between">
          <h2 className="font-headline text-base text-on-surface">
            {mode === "source" ? "Add Source" : "Add Target"}
          </h2>
          <div className="flex items-center gap-2">
            {[1, 2, 3, 4].map((s) => (
              <div
                key={s}
                className={`w-2 h-2 rounded-full transition-colors ${
                  s === step
                    ? "bg-primary"
                    : s < step
                      ? "bg-primary/40"
                      : "bg-outline-variant"
                }`}
              />
            ))}
          </div>
        </div>
        <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mt-1">
          {step === 1 && "Select a connector type"}
          {step === 2 && "Configure authentication"}
          {step === 3 && "Select tables or schemas"}
          {step === 4 && "Review and confirm"}
        </p>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        {step === 1 && renderStep1()}
        {step === 2 && renderStep2()}
        {step === 3 && renderStep3()}
        {step === 4 && renderStep4()}
      </div>

      {/* Footer */}
      <div className="px-4 py-3 border-t border-outline-variant flex items-center justify-between">
        <button
          type="button"
          onClick={closeSidebar}
          className="px-3 py-1.5 font-label text-[length:var(--text-label-sm)] text-on-surface-variant hover:text-on-surface transition-colors"
        >
          Cancel
        </button>
        <div className="flex items-center gap-2">
          {step >= 2 && (
            <button
              type="button"
              onClick={handleBack}
              className="px-3 py-1.5 border border-outline-variant font-label text-[length:var(--text-label-sm)] text-on-surface hover:bg-surface-container-high transition-colors"
            >
              Back
            </button>
          )}
          {step <= 3 && (
            <button
              type="button"
              onClick={handleNext}
              disabled={!canAdvance}
              className="px-3 py-1.5 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)] hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Next
            </button>
          )}
          {step === 4 && (
            <button
              type="button"
              onClick={handleConfirm}
              className="px-3 py-1.5 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)] hover:bg-primary/90 transition-colors"
            >
              Confirm
            </button>
          )}
        </div>
      </div>
    </div>
  );

  // ── Step 1: Select Type ─────────────────────────────────────────────────
  function renderStep1() {
    if (isLoading) {
      return (
        <div className="flex items-center justify-center p-8">
          <div className="text-center space-y-2">
            <Icon name="sync" size={24} className="text-on-surface-variant animate-spin mx-auto" />
            <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
              Loading connectors…
            </p>
          </div>
        </div>
      );
    }

    if (connectorDefs.length === 0) {
      return (
        <div className="flex items-center justify-center p-8">
          <div className="text-center space-y-2">
            <Icon name="extension_off" size={24} className="text-on-surface-variant mx-auto" />
            <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
              No connectors available
            </p>
          </div>
        </div>
      );
    }

    return (
      <div className="p-4 space-y-4">
        {/* Filters */}
        <div className="flex items-center gap-2">
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value as typeof filterCategory)}
            className="bg-surface-container-low border border-outline-variant px-2 py-1.5 font-label text-[length:var(--text-label-sm)] text-on-surface focus:border-primary focus:outline-none"
          >
            {filterOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <div className="flex-1 relative">
            <Icon
              name="search"
              size={16}
              className="absolute left-2 top-1/2 -translate-y-1/2 text-on-surface-variant"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search connectors…"
              className="w-full bg-surface-container-low border border-outline-variant pl-8 pr-3 py-1.5 font-body text-[length:var(--text-body-sm)] text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        {/* Grouped connector grid */}
        {(Object.entries(groupedConnectors) as [ConnectorDef["category"], ConnectorDef[]][]).map(
          ([category, items]) => {
            if (items.length === 0) return null;
            return (
              <div key={category}>
                <h3 className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-2">
                  {categoryLabels[category]}
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  {items.map((connector) => (
                    <button
                      key={connector.id}
                      type="button"
                      onClick={() => handleSelectConnector(connector)}
                      className={`flex items-center gap-2 p-2.5 border transition-colors text-left ${
                        selectedConnector?.id === connector.id
                          ? "border-primary bg-primary-container text-on-primary-container"
                          : "border-outline-variant hover:bg-surface-container-high text-on-surface"
                      }`}
                    >
                      <Icon
                        name={
                          connector.category === "semantic-model"
                            ? "hub"
                            : connector.category === "file"
                              ? "description"
                              : "database"
                        }
                        size={18}
                        className={
                          selectedConnector?.id === connector.id
                            ? "text-primary"
                            : "text-on-surface-variant"
                        }
                      />
                      <span className="font-body text-[length:var(--text-body-sm)] truncate">
                        {connector.name}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            );
          }
        )}
      </div>
    );
  }

  // ── Step 2: Configure Auth ───────────────────────────────────────────────
  function renderStep2() {
    const hasAuthMethods = authMethods.length > 0;

    return (
      <div className="p-4 space-y-4">
        {/* Existing connections collapsible */}
        {(matchingDataSources.length > 0 || dataSourcesStore.loading) && (
          <div className="border border-outline-variant">
            <button
              type="button"
              onClick={() => setExistingConnectionsExpanded(!existingConnectionsExpanded)}
              className="flex items-center justify-between w-full px-3 py-2 hover:bg-surface-container-high transition-colors"
            >
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface">
                Select Existing Connection
              </span>
              <div className="flex items-center gap-2">
                {dataSourcesStore.loading && (
                  <Icon name="sync" size={14} className="text-on-surface-variant animate-spin" />
                )}
                <Icon
                  name={existingConnectionsExpanded ? "expand_less" : "expand_more"}
                  size={18}
                  className="text-on-surface-variant"
                />
              </div>
            </button>
            {existingConnectionsExpanded && (
              <div className="border-t border-outline-variant px-3 py-2 space-y-1.5">
                {dataSourcesStore.loading && matchingDataSources.length === 0 && (
                  <div className="flex items-center gap-2 py-2 justify-center">
                    <Icon name="sync" size={16} className="text-on-surface-variant animate-spin" />
                    <span className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
                      Loading connections…
                    </span>
                  </div>
                )}
                {dataSourcesStore.error && (
                  <div className="flex items-center gap-2 px-2 py-1.5 bg-error-container text-on-error-container">
                    <Icon name="error" size={14} className="text-error shrink-0" />
                    <span className="font-body text-[length:var(--text-body-sm)]">
                      Failed to load connections. Data may be outdated.
                    </span>
                  </div>
                )}
                {matchingDataSources.map((ds) => (
                  <button
                    key={ds.id}
                    type="button"
                    onClick={() => handleSelectExistingConnection(ds)}
                    className={`flex items-center justify-between w-full px-2 py-1.5 transition-colors ${
                      existingConnectionId === ds.id
                        ? "bg-primary-container text-on-primary-container"
                        : "hover:bg-surface-container-high text-on-surface"
                    }`}
                  >
                    <span className="font-body text-[length:var(--text-body-sm)] truncate">
                      {ds.name}
                    </span>
                    <StatusBadge
                      status={statusMap[ds.status] ?? "pending"}
                      label={ds.status}
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Divider */}
        {(matchingDataSources.length > 0 || dataSourcesStore.loading) && (
          <div className="flex items-center gap-3">
            <div className="flex-1 h-px bg-outline-variant" />
            <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
              or configure new
            </span>
            <div className="flex-1 h-px bg-outline-variant" />
          </div>
        )}

        {/* Auth method selector */}
        {hasAuthMethods && authMethods.length > 1 && (
          <div>
            <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">
              Auth Method
            </label>
            <select
              value={selectedAuthMethod ?? authMethods[0]?.name ?? ""}
              onChange={(e) => {
                setSelectedAuthMethod(e.target.value);
                setAuthConfig({});
              }}
              className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
            >
              {authMethods.map((m) => (
                <option key={m.name} value={m.name}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Dynamic form */}
        {hasAuthMethods && activeAuthMethod ? (
          <DynamicFormRenderer
            ref={formRef}
            fields={activeAuthMethod.fields as Parameters<typeof DynamicFormRenderer>[0]["fields"]}
            onSubmit={(values) => setAuthConfig(values)}
            defaultValues={authConfig}
          />
        ) : (
          <div className="flex items-center justify-center p-6">
            <div className="text-center space-y-2">
              <Icon name="info" size={20} className="text-on-surface-variant mx-auto" />
              <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
                Configuration not available for this connector.
              </p>
              <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
                You can proceed with default settings or select an existing connection above.
              </p>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── Step 3: Discover Schemas ────────────────────────────────────────────
  function renderStep3() {
    if (!selectedConnector) return null;

    // File connectors: simple path input
    if (selectedConnector.category === "file") {
      return (
        <div className="p-4 space-y-4">
          <div>
            <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">
              File Path / URI
            </label>
            <input
              type="text"
              placeholder="s3://bucket/path/to/file.csv"
              className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
              onChange={(e) => {
                setAuthConfig((prev) => ({ ...prev, filePath: e.target.value }));
              }}
            />
          </div>
          <div>
            <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">
              Format
            </label>
            <select
              className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
              onChange={(e) => {
                setAuthConfig((prev) => ({ ...prev, fileFormat: e.target.value }));
              }}
            >
              <option value="csv">CSV</option>
              <option value="json">JSON</option>
              <option value="parquet">Parquet</option>
              <option value="avro">Avro</option>
              <option value="orc">ORC</option>
            </select>
          </div>
        </div>
      );
    }

    // Table connectors: database tree browser
    // Use the connector slug (e.g. "postgresql") for the introspection API
    const connectorSlug = (selectedCatalogConnector as unknown as { slug?: string })?.slug
      ?? selectedConnector.name.toLowerCase();

    return (
      <div className="flex flex-col h-full">
        <DatabaseTreeBrowser
          connectorType={connectorSlug}
          authConfig={authConfig}
          selectedTable={selectedTable}
          onSelectTable={setSelectedTable}
          connectorName={selectedConnector.name}
        />
        {selectedTable && <SelectedTablePreview selectedTable={selectedTable} />}
        {selectedTable && (
          <div className="px-4 py-2 border-t border-outline-variant">
            <button
              type="button"
              onClick={() => setStep(4)}
              className="w-full px-3 py-2 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)] hover:bg-primary/90 transition-colors"
            >
              Create Connection
            </button>
          </div>
        )}
      </div>
    );
  }

  // ── Step 4: Preview ─────────────────────────────────────────────────────
  function renderStep4() {
    if (!selectedConnector) return null;

    // Semantic model preview
    if (selectedConnector.category === "semantic-model") {
      const model = semanticModelStore.data.find((m) => m.id === selectedConnector.id);
      return (
        <div className="p-4 space-y-4">
          <h3 className="font-headline text-sm text-on-surface">Semantic Model</h3>
          <div className="border border-outline-variant p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
                Name
              </span>
              <span className="font-body text-[length:var(--text-body-sm)] text-on-surface">
                {model?.name ?? selectedConnector.name}
              </span>
            </div>
            {model?.version && (
              <div className="flex items-center justify-between">
                <span className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
                  Version
                </span>
                <span className="font-body text-[length:var(--text-body-sm)] text-on-surface">
                  {model.version}
                </span>
              </div>
            )}
            {model?.status && (
              <div className="flex items-center justify-between">
                <span className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
                  Status
                </span>
                <StatusBadge
                  status={statusMap[model.status] ?? "pending"}
                  label={model.status}
                />
              </div>
            )}
            {model?.entityCount != null && (
              <div className="flex items-center justify-between">
                <span className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
                  Entities
                </span>
                <span className="font-body text-[length:var(--text-body-sm)] text-on-surface">
                  {model.entityCount}
                </span>
              </div>
            )}
          </div>

          {/* Alias override */}
          <div>
            <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">
              Node Label (optional)
            </label>
            <input
              type="text"
              value={alias}
              onChange={(e) => setAlias(e.target.value)}
              placeholder={selectedConnector.name}
              className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
        </div>
      );
    }

    // Standard connector preview
    return (
      <div className="p-4 space-y-4">
        <h3 className="font-headline text-sm text-on-surface">Summary</h3>
        <div className="border border-outline-variant p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
              Connector
            </span>
            <span className="font-body text-[length:var(--text-body-sm)] text-on-surface">
              {selectedConnector.name}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
              Category
            </span>
            <span className="font-body text-[length:var(--text-body-sm)] text-on-surface capitalize">
              {selectedConnector.category}
            </span>
          </div>
          {selectedTable && (
            <div className="flex items-center justify-between">
              <span className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
                Table
              </span>
              <span className="font-body text-[length:var(--text-body-sm)] text-on-surface">
                {selectedTable.schema}.{selectedTable.table.name}
              </span>
            </div>
          )}
          {existingConnectionId && (
            <div className="flex items-center justify-between">
              <span className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
                Connection
              </span>
              <span className="font-body text-[length:var(--text-body-sm)] text-on-surface">
                Existing ({existingConnectionId.slice(0, 8)}…)
              </span>
            </div>
          )}
          {activeAuthMethod && !existingConnectionId && (
            <div className="flex items-center justify-between">
              <span className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
                Auth Method
              </span>
              <span className="font-body text-[length:var(--text-body-sm)] text-on-surface">
                {activeAuthMethod.name}
              </span>
            </div>
          )}
        </div>

        {/* Target-specific options */}
        {mode === "target" && (
          <div className="space-y-3">
            <div>
              <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">
                Materialization
              </label>
              <select
                value={materialization}
                onChange={(e) => setMaterialization(e.target.value as typeof materialization)}
                className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
              >
                <option value="table">Table</option>
                <option value="view">View</option>
                <option value="incremental">Incremental</option>
                <option value="ephemeral">Ephemeral</option>
              </select>
            </div>
            <div>
              <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">
                Target Schema
              </label>
              <select
                value={targetSchema}
                onChange={(e) => setTargetSchema(e.target.value as typeof targetSchema)}
                className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
              >
                <option value="raw">Raw</option>
                <option value="staging">Staging</option>
                <option value="intermediate">Intermediate</option>
                <option value="marts">Marts</option>
              </select>
            </div>
          </div>
        )}

        {/* Alias override */}
        <div>
          <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">
            Node Label (optional)
          </label>
          <input
            type="text"
            value={alias}
            onChange={(e) => setAlias(e.target.value)}
            placeholder={selectedTable?.table.name ?? selectedConnector.name}
            className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
          />
        </div>
      </div>
    );
  }
}
