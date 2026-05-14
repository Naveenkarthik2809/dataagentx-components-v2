"use client";

import { useState, useEffect, useMemo } from "react";
import { Icon } from "@/components/ui/icon";
import { StatusBadge } from "@/components/ui/status-badge";
import type { StatusType } from "@/components/ui/status-badge";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { useConnectorsStore } from "@/stores/connectors-store";
import { useSemanticModelStore } from "@/stores/semantic-model-store";
import { DatabaseTreeBrowser, SelectedTablePreview, type SelectedTableInfo } from "./database-tree-browser";
import type { ConnectorDef } from "@/lib/pipeline-workspace/types";
import type { Connector } from "@/lib/mock/generators";

interface ConnectorPickerProps {
  mode: "source" | "target";
}

const categoryLabels: Record<ConnectorDef["category"], string> = {
  table: "Table Connectors",
  file: "File Connectors",
  "semantic-model": "Semantic Models",
};

const filterOptions: { value: "all" | "table" | "file" | "semantic-model"; label: string }[] = [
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
};

export function ConnectorPicker({ mode }: ConnectorPickerProps) {
  const isSource = mode === "source";
  const steps = ["Type", isSource ? "Source Location" : "Target Location", "Properties", "Preview"] as const;
  const nodeType = isSource ? "source-table" : "model";
  const buttonText = isSource ? "Create Source Connection" : "Create Target Connection";
  const accentColor = isSource ? "primary" : "secondary";

  const [step, setStep] = useState(1);
  const [selectedConnector, setSelectedConnector] = useState<ConnectorDef | null>(null);
  const [filterCategory, setFilterCategory] = useState<"all" | "table" | "file" | "semantic-model">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTable, setSelectedTable] = useState<SelectedTableInfo | null>(null);
  const [alias, setAlias] = useState("");
  const [materialization, setMaterialization] = useState<string>("table");
  const [targetSchema, setTargetSchema] = useState<string>("staging");

  const { closeSidebar, addNode, nodes } = useWorkspaceStore();

  // Read from stores instead of mock data
  const { data: connectorCatalog, loading: connectorsLoading, fetch: fetchConnectors, initialized: connectorsInitialized } = useConnectorsStore();
  const { data: semanticModels, loading: modelsLoading, fetch: fetchModels } = useSemanticModelStore();

  // Fetch connectors on mount if not yet initialized
  useEffect(() => {
    if (!connectorsInitialized) {
      fetchConnectors();
    }
  }, [connectorsInitialized, fetchConnectors]);

  // Fetch semantic models on mount if empty
  useEffect(() => {
    if (semanticModels.length === 0) {
      fetchModels();
    }
  }, [semanticModels.length, fetchModels]);

  // Map Connector records from the catalog store to ConnectorDef-compatible objects
  const connectorDefs: ConnectorDef[] = useMemo(() => {
    const categoryMap: Record<Connector["category"], ConnectorDef["category"]> = {
      database: "table",
      warehouse: "table",
      file: "file",
      streaming: "file",
      saas: "table",
      api: "table",
    };

    const mapped: ConnectorDef[] = connectorCatalog.map((c) => ({
      id: c.id,
      name: c.name,
      icon: c.icon,
      category: categoryMap[c.category] ?? "table",
    }));

    // Add semantic models as ConnectorDef entries
    const semanticModelDefs: ConnectorDef[] = semanticModels.map((m) => ({
      id: `sm-${m.id}`,
      name: m.name,
      icon: "schema",
      category: "semantic-model" as const,
    }));

    return [...mapped, ...semanticModelDefs];
  }, [connectorCatalog, semanticModels]);

  const filtered = connectorDefs.filter((c) => {
    if (filterCategory !== "all" && c.category !== filterCategory) return false;
    if (searchQuery && !c.name.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    return true;
  });

  const grouped = (["table", "file", "semantic-model"] as const)
    .map((cat) => ({ category: cat, label: categoryLabels[cat], connectors: filtered.filter((c) => c.category === cat) }))
    .filter((g) => g.connectors.length > 0);

  const isTableConnector = selectedConnector?.category === "table";
  const isSemanticModel = selectedConnector?.category === "semantic-model";

  // Look up matching semantic model for preview
  const matchedModel = isSemanticModel
    ? semanticModels.find((m) => m.name === selectedConnector?.name) ?? null
    : null;

  function handleConfirm() {
    if (!selectedConnector) return;
    let position: { x: number; y: number };
    if (isSource) {
      const maxY = nodes.length > 0 ? Math.max(...nodes.map((n) => n.position.y)) : 40;
      position = { x: 80, y: maxY + 80 };
    } else {
      const maxX = nodes.length > 0 ? Math.max(...nodes.map((n) => n.position.x + n.width)) + 40 : 1240;
      const ys = nodes.map((n) => n.position.y);
      const midY = ys.length > 0 ? Math.round((Math.min(...ys) + Math.max(...ys)) / 2) : 180;
      position = { x: maxX, y: midY };
    }
    const label = alias.trim() || selectedTable?.table.name || selectedConnector.name;
    const config: Record<string, unknown> = {
      database: selectedTable?.db ?? selectedConnector.name,
      schema: selectedTable?.schema,
      table: selectedTable?.table.name,
      columns: selectedTable?.table.columns,
    };
    if (!isSource) {
      config.targetSchema = targetSchema as "raw" | "staging" | "intermediate" | "marts";
      config.materialization = materialization as "table" | "view" | "incremental" | "ephemeral";
      config.nodeMode = "input-only";
    }
    addNode(nodeType, position, label, config);
    closeSidebar();
  }

  const canAdvance = (s: number) => {
    if (s === 1) return !!selectedConnector;
    if (s === 2) return isTableConnector ? !!selectedTable : true;
    if (s === 3) return true;
    return false;
  };

  return (
    <div className="flex flex-col h-full overflow-x-hidden">
      {/* Breadcrumb */}
      <div className="flex items-center gap-1 px-3 py-2 border-b border-outline-variant text-[length:var(--text-label-sm)] font-label">
        {steps.map((s, i) => {
          const stepNum = i + 1;
          const isDisabledSemantic = isSemanticModel && (stepNum === 2 || stepNum === 3);
          return (
            <span key={s} className="flex items-center gap-1">
              {i > 0 && <Icon name="chevron_right" size={14} className="text-on-surface-variant" />}
              <button
                type="button"
                onClick={() => { if (stepNum < step && !isDisabledSemantic) setStep(stepNum); }}
                className={`${isDisabledSemantic ? "opacity-40 cursor-not-allowed" : ""} ${step === stepNum ? "text-primary font-medium" : "text-on-surface-variant"} ${stepNum < step && !isDisabledSemantic ? "hover:underline cursor-pointer" : ""}`}
                disabled={stepNum >= step || isDisabledSemantic}
              >
                {stepNum}. {s}
              </button>
            </span>
          );
        })}
      </div>

      <div className="flex-1 overflow-y-auto">
        {/* Step 1: Type */}
        {step === 1 && (
          <div className="p-3 space-y-3">
            {(connectorsLoading || modelsLoading) && (
              <p className="text-on-surface-variant text-[length:var(--text-body-sm)] text-center py-8">Loading connectors…</p>
            )}
            {!connectorsLoading && !modelsLoading && connectorDefs.length === 0 && (
              <p className="text-on-surface-variant text-[length:var(--text-body-sm)] text-center py-8">Connector data is unavailable. Please check your connection or try again later.</p>
            )}
            {!connectorsLoading && !modelsLoading && connectorDefs.length > 0 && (
              <>
                <div className="flex gap-2">
                  <select value={filterCategory} onChange={(e) => setFilterCategory(e.target.value as typeof filterCategory)} className="flex-1 border border-outline-variant bg-surface-container-lowest px-2 py-1.5 text-[length:var(--text-body-sm)] text-on-surface font-label focus:outline-none focus:border-primary" aria-label="Filter connector type">
                    {filterOptions.map((opt) => (<option key={opt.value} value={opt.value}>{opt.label}</option>))}
                  </select>
                  <input type="text" placeholder="Search…" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="flex-1 border border-outline-variant bg-surface-container-lowest px-2 py-1.5 text-[length:var(--text-body-sm)] text-on-surface placeholder:text-on-surface-variant font-label focus:outline-none focus:border-primary" aria-label="Search connectors" />
                </div>
                {grouped.map((group) => (
                  <div key={group.category}>
                    <h3 className="font-headline text-[length:var(--text-label-md)] text-on-surface-variant uppercase tracking-widest mb-2">{group.label}</h3>
                    <div className="grid grid-cols-3 gap-2">
                      {group.connectors.map((connector) => {
                        const isSelected = selectedConnector?.id === connector.id;
                        return (
                          <button key={connector.id} type="button" onClick={() => { setSelectedConnector(connector); setSelectedTable(null); setAlias(""); }}
                            className={`flex flex-col items-center gap-1 border p-2 transition-colors text-center min-w-0 ${isSelected ? "border-primary bg-primary/10" : "border-outline-variant bg-surface-container-lowest hover:bg-surface-container-high"}`} aria-pressed={isSelected}>
                            <Icon name={connector.icon} size={20} className={isSelected ? "text-primary" : "text-on-surface-variant"} />
                            <span className="font-label text-[length:var(--text-label-sm)] text-on-surface truncate w-full">{connector.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
                {grouped.length === 0 && <p className="text-on-surface-variant text-[length:var(--text-body-sm)] text-center py-8">No connectors match your search.</p>}
              </>
            )}
          </div>
        )}

        {/* Step 2: Location */}
        {step === 2 && selectedConnector && (
          <div className="flex flex-col h-full">
            {isTableConnector ? (
              <>
                <div className="px-3 pt-3 pb-1 flex items-center justify-between">
                  <p className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant uppercase tracking-widest">
                    Select a {isSource ? "table" : "target table"} from {selectedConnector.name}
                  </p>
                  {selectedTable && (
                    <button
                      type="button"
                      onClick={handleConfirm}
                      className="flex items-center gap-1.5 bg-primary px-3 py-1 font-label text-[length:var(--text-label-sm)] text-on-primary hover:bg-primary/90 transition-colors"
                    >
                      <Icon name="add_link" size={14} />
                      Create Connection
                    </button>
                  )}
                </div>
                <DatabaseTreeBrowser selectedTable={selectedTable} onSelectTable={setSelectedTable} accentColor={accentColor} />
                {selectedTable && <SelectedTablePreview selectedTable={selectedTable} />}
              </>
            ) : (
              <div className="p-3 space-y-3">
                <p className="font-label text-[length:var(--text-body-sm)] text-on-surface">
                  Configure {isSource ? "source" : "target"} location for {selectedConnector.name}
                </p>
                <div className="border border-outline-variant bg-surface-container-low p-4 space-y-3">
                  <div>
                    <label className="block font-label text-[length:var(--text-label-sm)] text-on-surface-variant uppercase tracking-widest mb-1">Path / URI</label>
                    <input type="text" placeholder={isSource ? "e.g. s3://bucket/path" : "e.g. s3://bucket/output"} className="w-full border border-outline-variant bg-surface-container-lowest px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none" />
                  </div>
                  <div>
                    <label className="block font-label text-[length:var(--text-label-sm)] text-on-surface-variant uppercase tracking-widest mb-1">Format</label>
                    <select className="w-full border border-outline-variant bg-surface-container-lowest px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none">
                      <option>CSV</option><option>JSON</option><option>Parquet</option><option>Avro</option>
                    </select>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Step 3: Properties */}
        {step === 3 && selectedConnector && (
          <div className="p-3 space-y-3">
            <p className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant uppercase tracking-widest">
              {isSource ? "Node Properties" : "Target Properties"}
            </p>
            <div className="space-y-3">
              <div>
                <label className="block font-label text-[length:var(--text-label-sm)] text-on-surface-variant uppercase tracking-widest mb-1">Node Label</label>
                <input type="text" value={alias} onChange={(e) => setAlias(e.target.value)} placeholder={selectedTable?.table.name ?? selectedConnector.name} className="w-full border border-outline-variant bg-surface-container-lowest px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none" />
              </div>
              {isSource && selectedTable && (
                <div>
                  <label className="block font-label text-[length:var(--text-label-sm)] text-on-surface-variant uppercase tracking-widest mb-1">Columns ({selectedTable.table.columns.length})</label>
                  <div className="flex flex-wrap gap-1 max-h-32 overflow-y-auto">
                    {selectedTable.table.columns.map((col) => (
                      <span key={col.name} className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-xs font-mono ${col.isPii ? "bg-error-container text-on-error-container" : "bg-surface-container-high text-on-surface-variant"}`}>
                        {col.isPii && <Icon name="shield" size={10} />}
                        {col.name}
                        <span className="text-on-surface-variant/60">{col.type}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {!isSource && (
                <>
                  <div>
                    <label className="block font-label text-[length:var(--text-label-sm)] text-on-surface-variant uppercase tracking-widest mb-1">Materialization</label>
                    <select value={materialization} onChange={(e) => setMaterialization(e.target.value)} className="w-full border border-outline-variant bg-surface-container-lowest px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none">
                      <option value="table">Table</option><option value="view">View</option><option value="incremental">Incremental</option><option value="ephemeral">Ephemeral (CTE)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-label text-[length:var(--text-label-sm)] text-on-surface-variant uppercase tracking-widest mb-1">Target Schema</label>
                    <select value={targetSchema} onChange={(e) => setTargetSchema(e.target.value)} className="w-full border border-outline-variant bg-surface-container-lowest px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none">
                      <option value="raw">Raw</option><option value="staging">Staging</option><option value="intermediate">Intermediate</option><option value="marts">Marts</option>
                    </select>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Step 4: Preview */}
        {step === 4 && selectedConnector && (
          <div className="p-3 space-y-4">
            <h3 className="font-headline text-[length:var(--text-title-sm)] text-on-surface">Summary</h3>
            <div className="border border-outline-variant bg-surface-container-lowest p-4 space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-on-surface-variant">Connector</span><span className="text-on-surface font-medium">{selectedConnector.name}</span></div>
              <div className="flex justify-between"><span className="text-on-surface-variant">Category</span><span className="text-on-surface capitalize">{selectedConnector.category.replace("-", " ")}</span></div>

              {/* Semantic model preview */}
              {isSemanticModel && matchedModel && (
                <>
                  <div className="flex justify-between items-center">
                    <span className="text-on-surface-variant">Version</span>
                    <span className="text-on-surface">{matchedModel.version}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-on-surface-variant">Status</span>
                    <StatusBadge status={statusMap[matchedModel.status] ?? "pending"} label={matchedModel.status} />
                  </div>
                  <div className="flex justify-between">
                    <span className="text-on-surface-variant">Entities</span>
                    <span className="text-on-surface">{matchedModel.entityCount}</span>
                  </div>
                  <div className="pt-2 border-t border-outline-variant">
                    <p className="text-on-surface-variant text-xs">
                      This model will be added as a {isSource ? "source" : "target"} node
                    </p>
                  </div>
                </>
              )}

              {/* Table connector preview */}
              {selectedTable && (
                <>
                  <div className="flex justify-between"><span className="text-on-surface-variant">Database</span><span className="text-on-surface">{selectedTable.db}</span></div>
                  <div className="flex justify-between"><span className="text-on-surface-variant">Schema</span><span className="text-on-surface">{selectedTable.schema}</span></div>
                  <div className="flex justify-between"><span className="text-on-surface-variant">Table</span><span className="text-on-surface">{selectedTable.table.name}</span></div>
                  <div className="flex justify-between"><span className="text-on-surface-variant">Columns</span><span className="text-on-surface">{selectedTable.table.columns.length}</span></div>
                  <div className="flex justify-between"><span className="text-on-surface-variant">Rows</span><span className="text-on-surface">{selectedTable.table.rowCount.toLocaleString()}</span></div>
                </>
              )}

              {/* Target-specific fields */}
              {!isSource && !isSemanticModel && (
                <>
                  <div className="flex justify-between"><span className="text-on-surface-variant">Materialization</span><span className="text-on-surface capitalize">{materialization}</span></div>
                  <div className="flex justify-between"><span className="text-on-surface-variant">Target Schema</span><span className="text-on-surface capitalize">{targetSchema}</span></div>
                </>
              )}

              <div className="flex justify-between"><span className="text-on-surface-variant">Node Label</span><span className="text-on-surface font-medium">{alias.trim() || selectedTable?.table.name || selectedConnector.name}</span></div>
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="shrink-0 flex items-center justify-between gap-2 border-t border-outline-variant bg-surface-container-lowest px-3 py-2">
        <button type="button" onClick={closeSidebar} className="border border-outline-variant px-3 py-1.5 font-label text-[length:var(--text-label-md)] text-on-surface hover:bg-surface-container-high transition-colors">Cancel</button>
        <div className="flex gap-2">
          {step >= 2 && (
            <button type="button" onClick={() => {
              if (isSemanticModel && step === 4) { setStep(1); return; }
              setStep((s) => s - 1);
            }} className="border border-outline-variant px-3 py-1.5 font-label text-[length:var(--text-label-md)] text-on-surface hover:bg-surface-container-high transition-colors">Back</button>
          )}
          {step <= 3 && (
            <button type="button" disabled={!canAdvance(step)} onClick={() => {
              if (step === 1 && isSemanticModel) { setStep(4); return; }
              setStep((s) => s + 1);
            }} className="bg-primary px-3 py-1.5 font-label text-[length:var(--text-label-md)] text-on-primary hover:bg-primary/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed">
              {step === 1 && isSemanticModel ? buttonText : "Next"}
            </button>
          )}
          {step === 4 && (
            <button type="button" onClick={handleConfirm} className="bg-primary px-4 py-1.5 font-label text-[length:var(--text-label-md)] text-on-primary shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform">{buttonText}</button>
          )}
        </div>
      </div>
    </div>
  );
}
