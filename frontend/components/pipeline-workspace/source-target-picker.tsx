"use client";

import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { useDataSourcesStore } from "@/stores/data-sources-store";
import { useConnectorsStore } from "@/stores/connectors-store";
import { useConnectionWizardStore, TOTAL_STEPS, type WizardStep } from "@/stores/connection-wizard-store";
import { filterDataSources } from "@/lib/pipeline-workspace/source-target-filter";
import { DataSourceCard } from "./data-source-card";
import { StepIndicator } from "@/components/data/connection-wizard/step-indicator";
import { NavigationControls } from "@/components/data/connection-wizard/navigation-controls";
import { ConnectorSelectStep } from "@/components/data/connection-wizard/steps/connector-select-step";
import { AuthConfigStep } from "@/components/data/connection-wizard/steps/auth-config-step";
import { SchemaDiscoveryStep } from "@/components/data/connection-wizard/steps/schema-discovery-step";
import { ReviewSubmitStep } from "@/components/data/connection-wizard/steps/review-submit-step";
import type { Source } from "@/lib/mock/generators";
import type { Connector } from "@/lib/mock/generators";

type PickerMode = "source" | "target";
type PickerView = "listing" | "wizard";

// ── Step Labels for inline wizard ───────────────────────────────────────────

const WIZARD_STEP_LABELS: { label: string }[] = [
  { label: "Select Connector" },
  { label: "Configure Auth" },
  { label: "Discover Schema" },
  { label: "Review & Submit" },
];

/** Renders the appropriate wizard step content based on the current step */
function InlineWizardStepContent({ step }: { step: WizardStep }) {
  switch (step) {
    case 1:
      return <ConnectorSelectStep />;
    case 2:
      return <AuthConfigStep />;
    case 3:
      return <SchemaDiscoveryStep />;
    case 4:
      return <ReviewSubmitStep />;
    default:
      return null;
  }
}

/**
 * Resolves connector metadata (name, icon, category) for a given Data_Source
 * by matching `source.type` or `source.connectorType` against the connector catalog.
 */
function resolveConnectorInfo(
  source: Source,
  connectorCatalog: Connector[]
): { name: string; icon: string; category: string } | null {
  const sourceConnectorName = (source.type ?? source.connectorType ?? "").toLowerCase();
  if (!sourceConnectorName) return null;

  const match = connectorCatalog.find(
    (c) => c.name.toLowerCase() === sourceConnectorName
  );
  if (!match) return null;

  return { name: match.name, icon: match.icon, category: match.category };
}

export function SourceTargetPicker() {
  const [mode, setMode] = useState<PickerMode>("source");
  const [view, setView] = useState<PickerView>("listing");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState("");
  const [connectorTypeFilter, setConnectorTypeFilter] = useState("all");
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { closeSidebar, addNode, nodes, toggleInspector } = useWorkspaceStore();

  // Data Sources Store
  const dataSources = useDataSourcesStore((s) => s.data);
  const dataSourcesLoading = useDataSourcesStore((s) => s.loading);
  const dataSourcesError = useDataSourcesStore((s) => s.error);
  const fetchDataSources = useDataSourcesStore((s) => s.fetch);

  // Connectors Store
  const connectors = useConnectorsStore((s) => s.data);
  const connectorsInitialized = useConnectorsStore((s) => s.initialized);
  const connectorsLoading = useConnectorsStore((s) => s.loading);
  const connectorsError = useConnectorsStore((s) => s.error);
  const fetchConnectors = useConnectorsStore((s) => s.fetch);

  // Connection Wizard Store
  const wizardCurrentStep = useConnectionWizardStore((s) => s.currentStep);
  const openWizard = useConnectionWizardStore((s) => s.openWizard);
  const closeWizard = useConnectionWizardStore((s) => s.closeWizard);
  const wizardNextStep = useConnectionWizardStore((s) => s.nextStep);
  const wizardPrevStep = useConnectionWizardStore((s) => s.prevStep);
  const wizardSubmit = useConnectionWizardStore((s) => s.submit);
  const wizardSubmitting = useConnectionWizardStore((s) => s.submitting);
  const wizardSubmitError = useConnectionWizardStore((s) => s.submitError);
  const wizardCanProceedFn = useConnectionWizardStore((s) => s.canProceed);
  // Subscribe to state that canProceed depends on so the component re-renders
  const wizardSelectedConnector = useConnectionWizardStore((s) => s.selectedConnector);
  useConnectionWizardStore((s) => s.selectedAuthMethod);
  useConnectionWizardStore((s) => s.selectedTables);
  useConnectionWizardStore((s) => s.authConfig);
  const wizardConnectionName = useConnectionWizardStore((s) => s.connectionName);
  const wizardCanProceed = wizardCanProceedFn();

  // Fetch data sources on mount when store data is empty
  useEffect(() => {
    if (dataSources.length === 0 && !dataSourcesLoading && !dataSourcesError) {
      fetchDataSources();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch connectors on mount if not yet initialized
  useEffect(() => {
    if (!connectorsInitialized && !connectorsLoading) {
      fetchConnectors();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Debounce search query by 300ms
  useEffect(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 300);
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [searchQuery]);

  // Derive unique connector categories from the connector catalog
  const connectorCategories = useMemo(() => {
    const categories = new Set<string>();
    for (const connector of connectors) {
      if (connector.category) {
        categories.add(connector.category);
      }
    }
    return Array.from(categories).sort();
  }, [connectors]);

  // Apply filtering using the filterDataSources utility
  const filteredDataSources = useMemo(
    () => filterDataSources(dataSources, debouncedSearchQuery, connectorTypeFilter, connectors),
    [dataSources, debouncedSearchQuery, connectorTypeFilter, connectors]
  );

  const isSource = mode === "source";
  const isLoading = dataSourcesLoading || connectorsLoading;
  const error = dataSourcesError || connectorsError;

  /** Handle retry when fetch fails */
  const handleRetry = useCallback(() => {
    if (dataSourcesError) {
      fetchDataSources();
    }
    if (connectorsError) {
      fetchConnectors();
    }
  }, [dataSourcesError, connectorsError, fetchDataSources, fetchConnectors]);

  /** Open the inline connection wizard */
  const handleNewConnection = useCallback(() => {
    setView("wizard");
    openWizard();
  }, [openWizard]);

  /** Cancel the wizard and return to listing view (preserves search/filter state) */
  const handleWizardCancel = useCallback(() => {
    closeWizard();
    setView("listing");
  }, [closeWizard]);

  /** Handle wizard submission: create node from new data source on success */
  const handleWizardSubmit = useCallback(async () => {
    // Capture wizard state before submission resets it
    const connectorType = wizardSelectedConnector?.name?.toLowerCase() ?? wizardSelectedConnector?.name ?? "";
    const connectionName = wizardConnectionName || `${wizardSelectedConnector?.name ?? "Unknown"} Connection`;

    // Call the wizard submit (which calls dataSourcesStore.create internally)
    await wizardSubmit();

    // After submit, check if it succeeded by reading the wizard store state
    const wizardState = useConnectionWizardStore.getState();
    if (wizardState.submitError) {
      // Submission failed — remain on review step; error will be displayed in UI
      return;
    }

    // Submission succeeded — wizard has been reset, new data source is in the store
    // Find the newly created data source (last item appended by store's create action)
    const currentDataSources = useDataSourcesStore.getState().data;
    const newDataSource = currentDataSources[currentDataSources.length - 1];

    if (newDataSource) {
      // Create a canvas node from the new data source
      const nodeType = isSource ? "source" : "destination";

      let position: { x: number; y: number };
      if (isSource) {
        const y = nodes.length > 0 ? Math.max(...nodes.map((n) => n.position.y)) + 80 : 40;
        position = { x: 80, y };
      } else {
        const maxX = nodes.length > 0 ? Math.max(...nodes.map((n) => n.position.x + n.width)) + 40 : 1240;
        const ys = nodes.map((n) => n.position.y);
        const midY = ys.length > 0 ? Math.round((Math.min(...ys) + Math.max(...ys)) / 2) : 180;
        position = { x: maxX, y: midY };
      }

      const config: Record<string, unknown> = {
        connector: newDataSource.id,
        subtype: newDataSource.type ?? newDataSource.connectorType ?? connectorType,
      };
      if (!isSource) {
        config.nodeMode = "input-only";
      }

      const nodeId = addNode(nodeType, position, newDataSource.name ?? connectionName, config);
      closeSidebar();
      toggleInspector(nodeId);
    } else {
      // Fallback: close sidebar even if we can't find the new data source
      setView("listing");
    }
  }, [wizardSubmit, wizardSelectedConnector, wizardConnectionName, isSource, nodes, addNode, closeSidebar, toggleInspector]);

  /** Immediately drop a node onto the canvas when a data source card is clicked */
  const handleCardClick = useCallback(
    (dataSource: Source) => {
      const nodeType = isSource ? "source" : "destination";

      let position: { x: number; y: number };
      if (isSource) {
        const y = nodes.length > 0 ? Math.max(...nodes.map((n) => n.position.y)) + 80 : 40;
        position = { x: 80, y };
      } else {
        const maxX = nodes.length > 0 ? Math.max(...nodes.map((n) => n.position.x + n.width)) + 40 : 1240;
        const ys = nodes.map((n) => n.position.y);
        const midY = ys.length > 0 ? Math.round((Math.min(...ys) + Math.max(...ys)) / 2) : 180;
        position = { x: maxX, y: midY };
      }

      const config: Record<string, unknown> = {
        connector: dataSource.id,
        subtype: dataSource.type ?? dataSource.connectorType,
      };
      if (!isSource) {
        config.nodeMode = "input-only";
      }

      const nodeId = addNode(nodeType, position, dataSource.name, config);
      closeSidebar();
      toggleInspector(nodeId);
    },
    [isSource, nodes, addNode, closeSidebar, toggleInspector],
  );

  return (
    <div className="flex flex-col h-full overflow-x-hidden">
      {/* Source / Target toggle */}
      <div className="flex border-b border-outline-variant">
        <button
          type="button"
          onClick={() => setMode("source")}
          className={`flex-1 flex items-center justify-center gap-2 px-3 py-2.5 font-label text-[length:var(--text-label-md)] uppercase tracking-widest transition-colors ${
            mode === "source"
              ? "bg-primary text-on-primary"
              : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high"
          }`}
        >
          <Icon name="database" size={16} />
          Source
        </button>
        <button
          type="button"
          onClick={() => setMode("target")}
          className={`flex-1 flex items-center justify-center gap-2 px-3 py-2.5 font-label text-[length:var(--text-label-md)] uppercase tracking-widest transition-colors ${
            mode === "target"
              ? "bg-secondary text-on-secondary"
              : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high"
          }`}
        >
          <Icon name="cloud_upload" size={16} />
          Target
        </button>
      </div>

      {/* ── Wizard View ─────────────────────────────────────────────────── */}
      {view === "wizard" && (
        <div className="flex flex-col flex-1 overflow-hidden">
          {/* Wizard header with cancel */}
          <div className="flex items-center justify-between px-3 py-2 border-b border-outline-variant">
            <div className="flex items-center gap-2">
              <Icon name="cable" size={16} className="text-primary" />
              <span className="font-label text-[length:var(--text-label-md)] font-bold text-on-surface">
                New Connection
              </span>
            </div>
            <button
              type="button"
              onClick={handleWizardCancel}
              className="p-1 text-on-surface-variant hover:text-error hover:bg-error/5 transition-colors"
              aria-label="Cancel wizard"
            >
              <Icon name="close" size={16} />
            </button>
          </div>

          {/* Step indicator */}
          <div className="px-3 py-2 border-b border-outline-variant/30">
            <StepIndicator
              currentStep={wizardCurrentStep}
              totalSteps={TOTAL_STEPS}
              steps={WIZARD_STEP_LABELS.map((s, i) => ({
                label: s.label,
                completed: i + 1 < wizardCurrentStep,
              }))}
              compact
            />
          </div>

          {/* Wizard step content — scrollable */}
          <div className="flex-1 overflow-y-auto">
            <InlineWizardStepContent step={wizardCurrentStep} />

            {/* Submission error display */}
            {wizardSubmitError && (
              <div className="mx-3 mt-3 p-3 border border-error/30 bg-error/5">
                <div className="flex items-start gap-2">
                  <Icon name="error" size={16} className="text-error shrink-0 mt-0.5" />
                  <p className="font-label text-[length:var(--text-body-sm)] text-error">
                    {wizardSubmitError}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Navigation controls */}
          <div className="px-3 py-3 border-t border-outline-variant/30 shrink-0">
            <NavigationControls
              canGoBack={wizardCurrentStep > 1}
              canGoNext={wizardCanProceed && !wizardSubmitting}
              isLastStep={wizardCurrentStep === TOTAL_STEPS}
              onBack={wizardPrevStep}
              onNext={wizardNextStep}
              onSubmit={handleWizardSubmit}
            />
          </div>
        </div>
      )}

      {/* ── Listing View ────────────────────────────────────────────────── */}
      {view === "listing" && (
        <>
          {/* Hint */}
          <div className="px-3 py-2 bg-surface-container-low border-b border-outline-variant">
            <p className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
              Click a connection to add it as a {isSource ? "source" : "target"} node. Configure details in the inspector after.
            </p>
          </div>

          {/* Loading state */}
          {isLoading && (
            <div className="flex flex-col items-center justify-center py-12 px-4">
              <Icon name="progress_activity" size={32} className="text-primary animate-spin" />
              <p className="mt-3 font-label text-[length:var(--text-body-sm)] text-on-surface-variant">
                Loading connections…
              </p>
            </div>
          )}

          {/* Error state */}
          {!isLoading && error && (
            <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
              <Icon name="error" size={32} className="text-error" />
              <p className="mt-3 font-label text-[length:var(--text-body-sm)] text-error">
                {error}
              </p>
              <button
                type="button"
                onClick={handleRetry}
                className="mt-4 px-4 py-2 font-label text-[length:var(--text-label-md)] text-primary border border-primary hover:bg-primary/10 transition-colors"
              >
                Retry
              </button>
            </div>
          )}

          {/* Content: search + filter + cards */}
          {!isLoading && !error && (
            <div className="p-3 space-y-3">
              {/* New Connection button */}
              <button
                type="button"
                onClick={handleNewConnection}
                className="w-full flex items-center justify-center gap-2 px-3 py-2.5 border-2 border-dashed border-primary/50 text-primary font-label text-[length:var(--text-label-md)] font-bold uppercase tracking-widest hover:bg-primary/5 hover:border-primary transition-colors"
              >
                <Icon name="add" size={16} />
                New Connection
              </button>

              {/* Search input */}
              <input
                type="text"
                placeholder="Search connections…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full border border-outline-variant bg-surface-container-lowest px-2 py-1.5 text-[length:var(--text-body-sm)] text-on-surface placeholder:text-on-surface-variant font-label focus:outline-none focus:border-primary"
                aria-label="Search connections"
              />

              {/* Connector type filter dropdown */}
              <select
                value={connectorTypeFilter}
                onChange={(e) => setConnectorTypeFilter(e.target.value)}
                className="w-full border border-outline-variant bg-surface-container-lowest px-2 py-1.5 text-[length:var(--text-body-sm)] text-on-surface font-label focus:outline-none focus:border-primary"
                aria-label="Filter by connector type"
              >
                <option value="all">All connector types</option>
                {connectorCategories.map((category) => (
                  <option key={category} value={category}>
                    {category.charAt(0).toUpperCase() + category.slice(1)}
                  </option>
                ))}
              </select>

              {/* Empty state: no data sources at all */}
              {dataSources.length === 0 && (
                <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
                  <Icon name="link_off" size={32} className="text-on-surface-variant" />
                  <p className="mt-3 font-label text-[length:var(--text-body-sm)] text-on-surface-variant">
                    No connections available. Create a new connection to get started.
                  </p>
                </div>
              )}

              {/* Data source cards */}
              {dataSources.length > 0 && (
                <div className="space-y-2">
                  {filteredDataSources.map((source) => (
                    <DataSourceCard
                      key={source.id}
                      dataSource={source}
                      connectorInfo={resolveConnectorInfo(source, connectors)}
                      onClick={() => handleCardClick(source)}
                    />
                  ))}

                  {/* Empty state: no matches for active filters */}
                  {filteredDataSources.length === 0 && (
                    <div className="flex flex-col items-center justify-center py-8 px-4 text-center">
                      <Icon name="search_off" size={28} className="text-on-surface-variant" />
                      <p className="mt-2 font-label text-[length:var(--text-body-sm)] text-on-surface-variant">
                        No connections match your search or filter.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
