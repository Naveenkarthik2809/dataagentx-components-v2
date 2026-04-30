"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { SourceTableCard } from "@/components/domain-modeler/source-table-card";
import { SemanticModelCard } from "@/components/domain-modeler/semantic-model-card";
import { useDataSourcesStore } from "@/stores/data-sources-store";
import { useDomainModelerStore } from "@/stores/domain-modeler-store";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import type { Source } from "@/lib/mock/generators";
import type { SourceTable } from "@/lib/mock/generators/domain-models";
import { mockId } from "@/lib/mock/generators/helpers";
import { useSearchParams, useRouter } from "next/navigation";
import { CreationStepper } from "@/components/domain-modeler/creation-stepper";
import { useModelCreationStore } from "@/stores/model-creation-store";
import { useSemanticModelStore } from "@/stores/semantic-model-store";
import { getSemanticModelTables, type SemanticModelTable } from "@/lib/mock/semantic-model-tables";

// ── Mock table data per connection (simulated) ──────────────────────────────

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

export default function EntitiesPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const isNewModel = searchParams.get("mode") === "new";
  const isEditModel = searchParams.get("mode") === "edit";
  const isWizardMode = isNewModel || isEditModel;

  const connections = useDataSourcesStore((s) => s.data);
  const allModels = useDomainModelerStore((s) => s.data);
  const addSourceTableToModel = useDomainModelerStore((s) => s.addSourceTableToModel);
  const removeSourceTableFromModel = useDomainModelerStore((s) => s.removeSourceTableFromModel);

  // Creation store (for new mode)
  const creationStore = useModelCreationStore();
  const storeModelName = useModelCreationStore((s) => s.modelName);
  const storeConnectionId = useModelCreationStore((s) => s.selectedConnectionId);
  const storeTableIds = useModelCreationStore((s) => s.selectedTableIds);
  const setSelectedTableIds = useModelCreationStore((s) => s.setSelectedTableIds);
  const setSelectedTableNames = useModelCreationStore((s) => s.setSelectedTableNames);

  // Use store state in new mode, local state otherwise
  const [localConnectionId, setLocalConnectionId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [tableSearch, setTableSearch] = useState("");
  const [localTableIds, setLocalTableIds] = useState<Set<string>>(new Set());
  const [selectedSemanticModelId, setSelectedSemanticModelId] = useState<string | null>(null);

  const selectedConnectionId = isWizardMode ? storeConnectionId : localConnectionId;
  const selectedTableIds = isWizardMode ? storeTableIds : localTableIds;
  const modelName = isWizardMode ? storeModelName : "New Domain Model";

  // Start creation flow if new mode (in useEffect to avoid setState during render)
  const creationActive = useModelCreationStore((s) => s.active);
  useEffect(() => {
    if (isNewModel && !creationActive) {
      creationStore.startCreation();
    }
    // Edit mode: store is loaded from the overview page via loadForEdit
  }, [isNewModel, creationActive, creationStore]);

  const activeModel = allModels[0] ?? null;

  // Semantic models for the sidebar
  const semanticModels = useSemanticModelStore((s) => s.data);
  const deployedSemanticModels = useMemo(
    () => semanticModels.filter((m) => m.status === "active"),
    [semanticModels],
  );

  // Selected semantic model and its tables
  const selectedSemanticModel = useMemo(
    () => deployedSemanticModels.find((m) => m.id === selectedSemanticModelId) ?? null,
    [deployedSemanticModels, selectedSemanticModelId],
  );
  const semanticModelTables = useMemo(
    () => selectedSemanticModel ? getSemanticModelTables(selectedSemanticModel.name) : [],
    [selectedSemanticModel],
  );
  const semanticTablesLocked = !!selectedSemanticModel;
  const filteredSemanticTables = useMemo(() => {
    if (!tableSearch) return semanticModelTables;
    const q = tableSearch.toLowerCase();
    return semanticModelTables.filter(
      (t) => t.name.toLowerCase().includes(q) || t.schema.toLowerCase().includes(q),
    );
  }, [semanticModelTables, tableSearch]);

  const filteredConnections = useMemo(() => {
    if (!searchQuery) return connections;
    const q = searchQuery.toLowerCase();
    return connections.filter((c) => c.name.toLowerCase().includes(q));
  }, [connections, searchQuery]);

  const selectedConnection = useMemo(
    () => connections.find((c) => c.id === selectedConnectionId) ?? null,
    [connections, selectedConnectionId],
  );

  // Mock tables for the selected connection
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

  const toggleTable = useCallback((id: string) => {
    if (selectedSemanticModelId) return;
    if (isWizardMode) {
      creationStore.toggleTable(id);
    } else {
      setLocalTableIds((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    }
  }, [isWizardMode, creationStore, selectedSemanticModelId]);

  // Stable key for selected table IDs to use in effect dependency
  const selectedTableKey = useMemo(() => Array.from(selectedTableIds).sort().join(","), [selectedTableIds]);

  useEffect(() => {
    if (!selectedSemanticModel) return;
    const semanticTableIds = semanticModelTables.map((t) => t.id).sort();
    const semanticTableKey = semanticTableIds.join(",");
    if (semanticTableKey === selectedTableKey) return;

    if (isWizardMode) {
      setSelectedTableIds(semanticTableIds);
      setSelectedTableNames(semanticModelTables.map((t) => t.name));
    } else {
      setLocalTableIds(new Set(semanticTableIds));
    }
  }, [
    selectedSemanticModel,
    semanticModelTables,
    isWizardMode,
    selectedTableKey,
    setSelectedTableIds,
    setSelectedTableNames,
  ]);

  // Persist selected table names to the creation store so Step 2 can reference entities
  useEffect(() => {
    if (!isWizardMode || mockTables.length === 0 || !selectedTableKey) return;
    const selectedMock = mockTables.filter((t) => selectedTableIds.has(t.id));
    const names = selectedMock.map((t) => t.name);
    useModelCreationStore.getState().setSelectedTableNames(names);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isWizardMode, selectedTableKey, mockTables]);

  // Existing model source tables
  const existingSourceTables: SourceTable[] = useMemo(() => {
    if (!activeModel) return [];
    return activeModel.entities.flatMap((e) => e.sourceTables);
  }, [activeModel]);

  const handleDeleteTable = useCallback(
    (tableId: string) => {
      if (!activeModel) return;
      removeSourceTableFromModel(activeModel.id, tableId);
    },
    [activeModel, removeSourceTableFromModel],
  );

  // ── VIEW MODE: existing model ──────────────────────────────────────────
  if (!isWizardMode) {
    return (
      <div className="p-[var(--content-padding)]">
        <header className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6 border-b border-outline-variant/30 pb-6 mb-8">
          <div>
            <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-primary block mb-1">
              Domain Model Detail
            </span>
            <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface">
              {activeModel?.name ?? "Entity Map"}
            </h1>
          </div>
          <span className="bg-surface-container-high px-3 py-1.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant flex items-center gap-2">
            <Icon name="commit" size={16} />
            v{activeModel?.version ?? "1.0.0"}
          </span>
        </header>

        {/* Bento grid: Source Tables (col-8) + Semantic Models (col-4) */}
        <div className="grid grid-cols-12 gap-8">
          <div className="col-span-12 xl:col-span-8 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface">Source Tables</h3>
              <button
                type="button"
                onClick={() => router.push("/models/domain-models/entities?mode=new")}
                className="flex items-center gap-1 bg-primary text-on-primary px-4 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest"
              >
                <Icon name="add" size={16} />
                Add Table
              </button>
            </div>
            <div className="bg-surface-container-lowest shadow-brutalist p-4 flex flex-col gap-3 border border-outline-variant/15">
              {existingSourceTables.map((table) => (
                <SourceTableCard key={table.id} table={table} onDelete={() => handleDeleteTable(table.id)} />
              ))}
              {existingSourceTables.length === 0 && (
                <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant py-8 text-center">
                  No source tables yet. Click "Add Table" to select from your connections.
                </p>
              )}
            </div>
          </div>
          <div className="col-span-12 xl:col-span-4 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface">Semantic Models</h3>
              <button type="button" className="flex items-center gap-1 border border-outline-variant text-on-surface px-4 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest hover:border-primary hover:text-primary transition-colors">
                <Icon name="link" size={16} />
                Link
              </button>
            </div>
            <div className="flex flex-col gap-3">
              {activeModel?.semanticModels.map((sm) => (
                <SemanticModelCard key={sm.id} model={sm} />
              ))}
              {(!activeModel || activeModel.semanticModels.length === 0) && (
                <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant py-8 text-center">No semantic models linked.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── NEW MODEL MODE: connection picker + table selection ────────────────
  return (
    <div className="flex flex-col h-[calc(100vh-var(--topbar-height))] overflow-hidden -mx-[var(--content-padding)] -mb-[var(--content-padding)]">
      {/* Stepper — above everything */}
      <div className="shrink-0">
        <CreationStepper currentStep={1} />
      </div>

      {/* Full-width model name header */}
      <div className="px-4 py-5 border-b border-outline-variant/15 bg-surface-container-lowest shrink-0">
        <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-2">
          Model Name
        </label>
        <input
          type="text"
          value={modelName}
          onChange={(e) => creationStore.setModelName(e.target.value)}
          className="font-headline text-[length:var(--text-display-lg)] text-on-surface bg-transparent border-0 border-b-2 border-outline-variant focus:border-primary outline-none w-full max-w-2xl p-0 pb-1 transition-colors"
        />
      </div>

      {/* Two-column layout below */}
      <div className="flex flex-1 overflow-hidden">
      {/* Left: Connections + Semantic Models sidebar */}
      <aside className="w-64 border-r border-outline-variant/15 bg-surface-container-lowest flex flex-col overflow-y-auto shrink-0">
        {/* ── Connections section ── */}
        <div className="p-4 border-b border-outline-variant/15 sticky top-0 bg-surface-container-lowest z-10">
          <h2 className="font-headline text-base font-bold mb-3 text-on-surface">Connections</h2>
          <button
            type="button"
            className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-primary/10 text-primary hover:bg-primary/20 transition-colors border border-primary/20 font-label text-xs uppercase tracking-wider"
          >
            <Icon name="add_link" size={16} /> Add Connection
          </button>
        </div>

        <div className="flex flex-col p-3 gap-1.5">
          {filteredConnections.map((conn) => {
            const isActive = conn.id === selectedConnectionId;
            return (
              <div
                key={conn.id}
                onClick={() => {
                  if (isWizardMode) { creationStore.setSelectedConnection(conn.id); } else { setLocalConnectionId(conn.id); }
                  setSelectedSemanticModelId(null);
                  setTableSearch("");
                }}
                className={`flex items-start gap-2 p-3 cursor-pointer relative transition-colors border ${
                  isActive ? "border-primary/40 bg-primary/5" : "border-outline-variant/20 hover:bg-surface-container-low"
                }`}
              >
                {isActive && <div className="absolute left-0 top-0 bottom-0 w-0.5 bg-primary" />}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <Icon name="storage" size={14} className={isActive ? "text-primary" : "text-on-surface-variant"} />
                    <span className="font-mono text-xs font-semibold text-on-surface truncate">{conn.name}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="bg-blue-100 text-blue-700 px-1.5 py-0.5 font-label text-[8px] font-bold uppercase tracking-wider">Source</span>
                    <span className="font-label text-[9px] uppercase text-gray-400">{conn.connectorType}</span>
                    <span className="font-mono text-[8px] text-gray-400">{conn.transferRate}</span>
                  </div>
                </div>
              </div>
            );
          })}
          {filteredConnections.length === 0 && (
            <div className="py-4 text-center">
              <Icon name="storage" size={20} className="text-on-surface-variant/30 mb-1 mx-auto" />
              <p className="font-body text-xs text-on-surface-variant">No connections</p>
            </div>
          )}
        </div>

        {/* ── Semantic Models section ── */}
        <div className="p-4 border-b border-outline-variant/15 border-t border-outline-variant/15 bg-surface-container-lowest">
          <h2 className="font-headline text-base font-bold text-on-surface">Semantic Models</h2>
        </div>

        <div className="flex flex-col p-3 gap-1.5">
          {deployedSemanticModels.map((sm) => (
            <div
              key={sm.id}
              onClick={() => {
                setSelectedSemanticModelId(sm.id);
                if (isWizardMode) { creationStore.setSelectedConnection(null); } else { setLocalConnectionId(null); }
                setTableSearch("");
              }}
              className={`flex items-start gap-2 p-3 cursor-pointer border transition-colors ${
                selectedSemanticModelId === sm.id ? "border-primary/40 bg-primary/5 relative" : "border-outline-variant/20 hover:bg-surface-container-low"
              }`}
            >
              {selectedSemanticModelId === sm.id && <div className="absolute left-0 top-0 bottom-0 w-0.5 bg-primary" />}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <Icon name="schema" size={14} className={selectedSemanticModelId === sm.id ? "text-primary" : "text-tertiary"} />
                  <span className="font-mono text-xs font-semibold text-on-surface truncate">{sm.name}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="bg-purple-100 text-purple-700 px-1.5 py-0.5 font-label text-[8px] font-bold uppercase tracking-wider">Semantic</span>
                  <span className="font-label text-[9px] uppercase text-gray-400">{sm.version}</span>
                  <span className="font-mono text-[8px] text-gray-400">{sm.entityCount} entities</span>
                </div>
              </div>
            </div>
          ))}
          {deployedSemanticModels.length === 0 && (
            <div className="py-4 text-center">
              <Icon name="schema" size={20} className="text-on-surface-variant/30 mb-1 mx-auto" />
              <p className="font-body text-xs text-on-surface-variant">No semantic models</p>
            </div>
          )}
        </div>
      </aside>

      {/* Right: Table selection canvas */}
      <section className="flex-1 overflow-y-auto bg-[#FAFAFC]">
        <div className="w-full p-4 md:p-6 flex flex-col gap-6">
          {selectedConnection ? (
            <>
              {/* Header & search */}
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-4">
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
                    <input
                      type="text"
                      value={tableSearch}
                      onChange={(e) => setTableSearch(e.target.value)}
                      placeholder="Filter tables by name or schema…"
                      className="bg-transparent border-none outline-none w-full text-sm font-body text-on-surface p-0 focus:ring-0"
                    />
                  </div>
                </div>
              </div>

              {/* Table cards grid */}
              <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3">
                {filteredTables.map((table) => {
                  const isSelected = selectedTableIds.has(table.id);
                  return (
                    <div
                      key={table.id}
                      onClick={() => toggleTable(table.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") toggleTable(table.id); }}
                      className={`bg-surface-container-lowest p-3 relative cursor-pointer transition-all ${
                        isSelected
                          ? "border border-primary shadow-[4px_4px_0px_0px_rgba(47,84,235,0.2)]"
                          : "border border-outline-variant/15 hover:border-outline-variant/40 hover:shadow-brutalist"
                      }`}
                    >
                      {/* Checkbox */}
                      <div className="absolute top-3 right-3">
                        <Icon
                          name={isSelected ? "check_box" : "check_box_outline_blank"}
                          size={18}
                          className={isSelected ? "text-primary" : "text-outline-variant"}
                        />
                      </div>

                      {/* Schema badge + name */}
                      <div className="mb-3 pr-6">
                        <span className="inline-block px-1.5 py-0.5 bg-surface-container-low font-label text-[8px] font-bold uppercase tracking-wider text-on-surface-variant mb-1.5 truncate max-w-full">
                          Schema: {table.schema}
                        </span>
                        <h3 className="font-headline font-bold text-sm text-on-surface flex items-center gap-1.5 truncate">
                          <Icon name="table" size={14} className={`shrink-0 ${isSelected ? "text-primary" : "text-on-surface-variant"}`} />
                          <span className="truncate">{table.name}</span>
                        </h3>
                      </div>

                      {/* Stats */}
                      <div className="grid grid-cols-2 gap-3 pt-2.5 border-t border-outline-variant/15">
                        <div>
                          <p className="font-label text-[8px] uppercase tracking-widest text-on-surface-variant mb-0.5">Rows</p>
                          <p className="font-bold text-on-surface text-xs">{table.rows}</p>
                        </div>
                        <div>
                          <p className="font-label text-[8px] uppercase tracking-widest text-on-surface-variant mb-0.5">Columns</p>
                          <p className="font-bold text-on-surface text-xs">{table.columns}</p>
                        </div>
                      </div>

                      {/* Column tags */}
                      {table.tags.length > 0 ? (
                        <div className="mt-2.5 flex flex-wrap gap-1">
                          {table.tags.map((tag) => (
                            <span key={tag} className="px-1.5 py-0.5 bg-surface-container-high font-label text-[8px] text-on-surface truncate">
                              {tag}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="mt-2.5 font-label text-[8px] font-bold uppercase tracking-widest text-on-surface-variant">
                          Metadata obscured
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          ) : selectedSemanticModel ? (
            <>
              {/* Semantic model tables header */}
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="bg-purple-100 text-purple-700 px-2 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider">Semantic</span>
                    <span className="font-label text-[9px] uppercase text-gray-400">{selectedSemanticModel.version}</span>
                  </div>
                  <h2 className="font-headline text-[length:var(--text-headline-md)] text-on-surface mb-1">
                    {selectedSemanticModel.name}
                  </h2>
                  <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                    {selectedSemanticModel.entityCount} entities · Select tables to include
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="relative bg-surface-container-lowest border-b-2 border-outline-variant focus-within:border-primary transition-colors flex items-center px-4 py-2.5 w-72">
                    <Icon name="search" size={18} className="text-on-surface-variant mr-3" />
                    <input
                      type="text"
                      value={tableSearch}
                      onChange={(e) => setTableSearch(e.target.value)}
                      placeholder="Filter tables…"
                      className="bg-transparent border-none outline-none w-full text-sm font-body text-on-surface p-0 focus:ring-0"
                    />
                  </div>
                </div>
              </div>

              {/* Semantic model table cards */}
              <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3">
                {filteredSemanticTables.map((table) => {
                  const isSelected = selectedTableIds.has(table.id);
                  return (
                    <div
                      key={table.id}
                      onClick={() => toggleTable(table.id)}
                      role={semanticTablesLocked ? undefined : "button"}
                      tabIndex={semanticTablesLocked ? -1 : 0}
                      aria-disabled={semanticTablesLocked || undefined}
                      onKeyDown={(e) => {
                        if (semanticTablesLocked) return;
                        if (e.key === "Enter" || e.key === " ") toggleTable(table.id);
                      }}
                      className={`bg-surface-container-lowest p-3 relative transition-all ${
                        isSelected
                          ? "border border-primary shadow-[4px_4px_0px_0px_rgba(47,84,235,0.2)]"
                          : "border border-outline-variant/15 hover:border-outline-variant/40 hover:shadow-brutalist"
                      } ${semanticTablesLocked ? "cursor-not-allowed opacity-80" : "cursor-pointer"}`}
                    >
                      <div className="absolute top-3 right-3">
                        <Icon name={isSelected ? "check_box" : "check_box_outline_blank"} size={18}
                          className={isSelected ? "text-primary" : "text-outline-variant"} />
                      </div>
                      <div className="mb-3 pr-6">
                        <span className="inline-block px-1.5 py-0.5 bg-surface-container-low font-label text-[8px] font-bold uppercase tracking-wider text-on-surface-variant mb-1.5 truncate max-w-full">
                          Schema: {table.schema}
                        </span>
                        <h3 className="font-headline font-bold text-sm text-on-surface flex items-center gap-1.5 truncate">
                          <Icon name="table" size={14} className={`shrink-0 ${isSelected ? "text-primary" : "text-on-surface-variant"}`} />
                          <span className="truncate">{table.name}</span>
                        </h3>
                      </div>
                      <div className="grid grid-cols-2 gap-3 pt-2.5 border-t border-outline-variant/15">
                        <div>
                          <p className="font-label text-[8px] uppercase tracking-widest text-on-surface-variant mb-0.5">Rows</p>
                          <p className="font-bold text-on-surface text-xs">{table.rows}</p>
                        </div>
                        <div>
                          <p className="font-label text-[8px] uppercase tracking-widest text-on-surface-variant mb-0.5">Columns</p>
                          <p className="font-bold text-on-surface text-xs">{table.columns}</p>
                        </div>
                      </div>
                      {table.tags.length > 0 ? (
                        <div className="mt-2.5 flex flex-wrap gap-1">
                          {table.tags.map((tag) => (
                            <span key={tag} className="px-1.5 py-0.5 bg-surface-container-high font-label text-[8px] text-on-surface truncate">{tag}</span>
                          ))}
                        </div>
                      ) : (
                        <p className="mt-2.5 font-label text-[8px] font-bold uppercase tracking-widest text-on-surface-variant">Metadata obscured</p>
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
                  Select a connection or semantic model from the left to browse its tables.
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
