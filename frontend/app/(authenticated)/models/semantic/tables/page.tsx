"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { useDataSourcesStore } from "@/stores/data-sources-store";
import { useSemanticModelStore, type SemanticTable } from "@/stores/semantic-model-store";
import { useSearchParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { SemanticWizardStepper } from "@/components/semantic-architect/semantic-wizard-stepper";

// ── Mock table generator (same as domain models) ────────────────────────────

interface MockTable {
  id: string;
  schema: string;
  name: string;
  rows: string;
  columns: number;
  tags: string[];
}

function generateMockTables(connectorType: string, count: number): MockTable[] {
  const schemas: Record<string, string[]> = {
    PostgreSQL: ["public", "clinical", "billing", "ref", "audit"],
    MySQL: ["main", "archive", "logs", "ref"],
    Snowflake: ["raw", "staging", "analytics", "marts"],
    BigQuery: ["dataset_prod", "dataset_staging", "dataset_raw"],
    default: ["public", "main", "data"],
  };
  const tableNames = [
    "patients", "encounters", "claims", "providers", "medications",
    "diagnoses", "procedures", "appointments", "users", "orders",
    "transactions", "products", "inventory", "shipments", "invoices",
    "payments", "subscriptions", "events", "sessions", "logs",
  ];
  const s = schemas[connectorType] ?? schemas.default;
  return Array.from({ length: count }, (_, i) => ({
    id: `tbl-${connectorType}-${i}`,
    schema: s[i % s.length],
    name: tableNames[i % tableNames.length],
    rows: ["1.4M", "8.2M", "12.5M", "45K", "320K", "2.1M", "890K", "5.6M"][i % 8],
    columns: [24, 45, 82, 18, 12, 36, 8, 55][i % 8],
    tags: i % 3 === 2
      ? []
      : [
          `${tableNames[i % tableNames.length].slice(0, -1)}_id (PK)`,
          ...(i % 2 === 0 ? ["status"] : [`${tableNames[(i + 3) % tableNames.length].slice(0, -1)}_id (FK)`]),
        ],
  }));
}

export default function SemanticTablesPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const urlMode = searchParams.get("mode");
  const urlId = searchParams.get("id");
  const isNewMode = urlMode === "new";
  const isEditMode = urlMode === "edit";
  const isWizardMode = isNewMode || isEditMode;

  // Data sources for connections
  const connections = useDataSourcesStore((s) => s.data);

  // Semantic model store
  const store = useSemanticModelStore();
  const wizardActive = useSemanticModelStore((s) => s.wizardActive);
  const wizardMode = useSemanticModelStore((s) => s.wizardMode);
  const wizardModelName = useSemanticModelStore((s) => s.wizardModelName);
  const wizardConnectionId = useSemanticModelStore((s) => s.wizardConnectionId);
  const wizardTableIds = useSemanticModelStore((s) => s.wizardTableIds);
  const wizardModelId = useSemanticModelStore((s) => s.wizardModelId);
  const allModels = useSemanticModelStore((s) => s.data);
  const modelTables = useSemanticModelStore((s) => s.modelTables);

  // Auto-start wizard for new mode
  useEffect(() => {
    if (isNewMode && !wizardActive) {
      store.startWizard();
    }
  }, [isNewMode, wizardActive, store]);

  const [tableSearch, setTableSearch] = useState("");

  const selectedConnection = useMemo(
    () => connections.find((c) => c.id === wizardConnectionId) ?? null,
    [connections, wizardConnectionId],
  );

  const mockTables = useMemo(() => {
    if (!selectedConnection) return [];
    const count = Math.min(Math.floor(selectedConnection.recordCount / 5000) + 3, 12);
    return generateMockTables(selectedConnection.connectorType, count);
  }, [selectedConnection]);

  const filteredTables = useMemo(() => {
    if (!tableSearch) return mockTables;
    const q = tableSearch.toLowerCase();
    return mockTables.filter(
      (t) => t.name.toLowerCase().includes(q) || t.schema.toLowerCase().includes(q),
    );
  }, [mockTables, tableSearch]);

  const toggleTable = useCallback(
    (id: string) => store.toggleWizardTable(id),
    [store],
  );

  const handleSave = useCallback(() => {
    if (wizardTableIds.size === 0) {
      toast.error("Select at least one table");
      return;
    }

    // Build SemanticTable[] from selected mock tables
    const selectedMockTables = mockTables.filter((t) => wizardTableIds.has(t.id));
    const semanticTables: SemanticTable[] = selectedMockTables.map((t) => ({
      id: t.id,
      name: t.name,
      schema: t.schema,
      connectionName: selectedConnection?.name ?? "Unknown",
      columnCount: t.columns,
      rows: t.rows,
    }));

    const modelId = wizardModelId ?? `sm-${Date.now()}`;

    if (wizardMode === "edit") {
      store.update(modelId, { name: wizardModelName });
      store.addTablesToModel(modelId, semanticTables);
    } else {
      store.create({
        id: modelId,
        name: wizardModelName,
        description: `Semantic model with ${semanticTables.length} tables`,
        entityCount: semanticTables.length,
      });
      store.addTablesToModel(modelId, semanticTables);
    }

    store.resetWizard();
    toast.success(wizardMode === "edit" ? "Tables updated!" : "Model created!");
    router.push("/models/semantic");
  }, [wizardTableIds, mockTables, selectedConnection, wizardModelId, wizardMode, wizardModelName, store, router]);

  // ── VIEW MODE (no mode param) — redirect to listing ───────────────────
  if (!isWizardMode) {
    return (
      <div className="flex items-center justify-center h-full p-[var(--content-padding)]">
        <div className="text-center">
          <Icon name="table_chart" size={48} className="text-on-surface-variant/40 mb-4 mx-auto" />
          <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant mb-4">
            Use the sidebar to navigate to a model's tables, or create a new model.
          </p>
        </div>
      </div>
    );
  }

  // ── WIZARD MODE: connection picker + table selection ───────────────────
  return (
    <div className="flex flex-col h-[calc(100vh-var(--topbar-height))] overflow-hidden">
      {/* Stepper */}
      <div className="px-8 pt-4 shrink-0">
        <SemanticWizardStepper currentStep={1} />
      </div>

      {/* Model name header */}
      <div className="px-8 py-4 border-b border-outline-variant/15 bg-surface-container-lowest shrink-0">
        <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-2">
          Model Name
        </label>
        <input
          type="text"
          value={wizardModelName}
          onChange={(e) => store.setWizardModelName(e.target.value)}
          className="font-headline text-[length:var(--text-display-lg)] text-on-surface bg-transparent border-0 border-b-2 border-outline-variant focus:border-primary outline-none w-full max-w-2xl p-0 pb-1 transition-colors"
        />
      </div>

      {/* Two-column layout */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left: Connections sidebar */}
        <aside className="w-72 bg-surface-container-low border-r border-outline-variant/15 flex flex-col shrink-0">
          <div className="p-6 pb-3 border-b border-outline-variant/15">
            <h2 className="font-headline font-bold text-xl tracking-tight text-on-surface uppercase mb-1">
              Connections
            </h2>
            <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
              Active Data Sources
            </p>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {connections.map((conn) => {
              const isActive = conn.id === wizardConnectionId;
              return (
                <button key={conn.id} type="button"
                  onClick={() => { store.setWizardConnection(conn.id); setTableSearch(""); }}
                  className={`w-full text-left bg-surface-container-lowest p-4 cursor-pointer transition-all relative ${
                    isActive
                      ? "border border-outline-variant/40 shadow-brutalist"
                      : "border border-outline-variant/15 hover:border-outline-variant/40"
                  }`}>
                  {isActive && <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary" />}
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <Icon name="storage" size={18} className={isActive ? "text-primary" : "text-on-surface-variant"} />
                      <h3 className="font-bold text-sm text-on-surface truncate">{conn.name}</h3>
                    </div>
                    {isActive && <span className="w-2 h-2 bg-primary" />}
                  </div>
                  <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-2">
                    {conn.connectorType} · {conn.owner.split("@")[0]}
                  </p>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 bg-surface-container-high font-label text-[10px] font-bold uppercase tracking-wider text-on-surface">
                      {isActive && mockTables.length > 0 ? mockTables.length : Math.floor(conn.recordCount / 5000) + 3} Tables
                    </span>
                    <span className="px-2 py-0.5 bg-surface-container-high font-label text-[10px] font-bold uppercase tracking-wider text-on-surface">
                      {conn.transferRate}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right: Table selection canvas */}
        <section className="flex-1 overflow-y-auto bg-surface pb-24">
          <div className="max-w-6xl mx-auto p-8">
            {selectedConnection ? (
              <>
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
                  <div>
                    <h2 className="font-headline text-[length:var(--text-headline-md)] text-on-surface mb-1">
                      {selectedConnection.name} Tables
                    </h2>
                    <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                      Select tables to include in the semantic model
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="relative bg-surface-container-lowest border-b-2 border-outline-variant focus-within:border-primary transition-colors flex items-center px-4 py-2.5 w-72">
                      <Icon name="search" size={18} className="text-on-surface-variant mr-3" />
                      <input type="text" value={tableSearch} onChange={(e) => setTableSearch(e.target.value)}
                        placeholder="Filter tables by name or schema…"
                        className="bg-transparent border-none outline-none w-full text-sm font-body text-on-surface p-0 focus:ring-0" />
                    </div>
                    <span className="px-3 py-1.5 bg-primary/10 font-label text-[length:var(--text-label-sm)] text-primary font-bold">
                      {wizardTableIds.size} selected
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-6">
                  {filteredTables.map((table) => {
                    const isSelected = wizardTableIds.has(table.id);
                    return (
                      <div key={table.id} onClick={() => toggleTable(table.id)} role="button" tabIndex={0}
                        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") toggleTable(table.id); }}
                        className={`bg-surface-container-lowest p-6 relative cursor-pointer transition-all ${
                          isSelected
                            ? "border border-primary shadow-[4px_4px_0px_0px_rgba(47,84,235,0.2)]"
                            : "border border-outline-variant/15 hover:border-outline-variant/40 hover:shadow-brutalist"
                        }`}>
                        <div className="absolute top-4 right-4">
                          <Icon name={isSelected ? "check_box" : "check_box_outline_blank"} size={22}
                            className={isSelected ? "text-primary" : "text-outline-variant"} />
                        </div>
                        <div className="mb-4">
                          <span className="inline-block px-2 py-0.5 bg-surface-container-low font-label text-[10px] font-bold uppercase tracking-wider text-on-surface-variant mb-3">
                            Schema: {table.schema}
                          </span>
                          <h3 className="font-headline font-bold text-[length:var(--text-title-md)] text-on-surface flex items-center gap-2 truncate">
                            <Icon name="table" size={18} className={isSelected ? "text-primary" : "text-on-surface-variant"} />
                            {table.name}
                          </h3>
                        </div>
                        <div className="grid grid-cols-2 gap-4 pt-4 border-t border-outline-variant/15">
                          <div>
                            <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mb-1">Rows</p>
                            <p className="font-bold text-on-surface text-sm">{table.rows}</p>
                          </div>
                          <div>
                            <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mb-1">Columns</p>
                            <p className="font-bold text-on-surface text-sm">{table.columns}</p>
                          </div>
                        </div>
                        {table.tags.length > 0 ? (
                          <div className="mt-4 flex flex-wrap gap-2">
                            {table.tags.map((tag) => (
                              <span key={tag} className="px-2 py-0.5 bg-surface-container-high font-label text-[10px] text-on-surface">{tag}</span>
                            ))}
                          </div>
                        ) : (
                          <p className="mt-4 font-label text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                            Metadata obscured
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="flex items-center justify-center py-24">
                <div className="text-center">
                  <Icon name="touch_app" size={48} className="text-on-surface-variant/40 mb-4 mx-auto" />
                  <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant">
                    Select a connection from the left to browse its tables.
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
