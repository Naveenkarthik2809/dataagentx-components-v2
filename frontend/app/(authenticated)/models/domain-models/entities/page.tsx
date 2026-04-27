"use client";

import { useCallback, useMemo, useState } from "react";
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

  const connections = useDataSourcesStore((s) => s.data);
  const allModels = useDomainModelerStore((s) => s.data);
  const addSourceTableToModel = useDomainModelerStore((s) => s.addSourceTableToModel);
  const removeSourceTableFromModel = useDomainModelerStore((s) => s.removeSourceTableFromModel);

  const [selectedConnectionId, setSelectedConnectionId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [tableSearch, setTableSearch] = useState("");
  const [selectedTableIds, setSelectedTableIds] = useState<Set<string>>(new Set());
  const [modelName, setModelName] = useState("New Domain Model");

  const activeModel = allModels[0] ?? null;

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
    setSelectedTableIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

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
  if (!isNewModel) {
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
    <div className="flex flex-col h-[calc(100vh-var(--topbar-height))] overflow-hidden">
      {/* Full-width model name header */}
      <div className="px-8 py-5 border-b border-outline-variant/15 bg-surface-container-lowest shrink-0">
        <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-2">
          Model Name
        </label>
        <input
          type="text"
          value={modelName}
          onChange={(e) => setModelName(e.target.value)}
          className="font-headline text-[length:var(--text-display-lg)] text-on-surface bg-transparent border-0 border-b-2 border-outline-variant focus:border-primary outline-none w-full max-w-2xl p-0 pb-1 transition-colors"
        />
      </div>

      {/* Two-column layout below */}
      <div className="flex flex-1 overflow-hidden">
      {/* Left: Connections sidebar */}
      <aside className="w-72 bg-surface-container-low border-r border-outline-variant/15 flex flex-col shrink-0 shadow-brutalist-left">
        <div className="p-6 pb-3 border-b border-outline-variant/15">
          <h2 className="font-headline font-bold text-xl tracking-tight text-on-surface uppercase mb-1">
            Connections
          </h2>
          <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
            Active Data Sources
          </p>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {filteredConnections.map((conn) => {
            const isActive = conn.id === selectedConnectionId;
            return (
              <button
                key={conn.id}
                type="button"
                onClick={() => { setSelectedConnectionId(conn.id); setSelectedTableIds(new Set()); setTableSearch(""); }}
                className={`w-full text-left bg-surface-container-lowest p-4 cursor-pointer transition-all relative ${
                  isActive
                    ? "border border-outline-variant/40 shadow-brutalist"
                    : "border border-outline-variant/15 hover:border-outline-variant/40"
                }`}
              >
                {isActive && <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary" />}
                <div className="flex items-start justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Icon name="storage" size={18} className={isActive ? "text-primary" : "text-on-surface-variant"} />
                    <h3 className="font-bold text-sm text-on-surface">{conn.name}</h3>
                  </div>
                  {isActive && <span className="w-2 h-2 bg-primary" />}
                </div>
                <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-2">
                  {conn.connectorType} · {conn.owner.split("@")[0]}
                </p>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 bg-surface-container-high font-label text-[10px] font-bold uppercase tracking-wider text-on-surface">
                    {mockTables.length > 0 && isActive ? mockTables.length : Math.floor(conn.recordCount / 5000) + 3} Tables
                  </span>
                  <span className="px-2 py-0.5 bg-surface-container-high font-label text-[10px] font-bold uppercase tracking-wider text-on-surface">
                    {conn.transferRate}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="p-4 border-t border-outline-variant/15 bg-surface-container-low">
          <button
            type="button"
            className="w-full py-3 border border-outline text-on-surface font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest hover:bg-surface-container-lowest transition-colors flex items-center justify-center gap-2"
          >
            <Icon name="add_link" size={18} />
            Add Connection
          </button>
        </div>
      </aside>

      {/* Right: Table selection canvas */}
      <section className="flex-1 overflow-y-auto bg-surface pb-24">
        <div className="max-w-6xl mx-auto p-8">
          {selectedConnection ? (
            <>
              {/* Header & search */}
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
                    <input
                      type="text"
                      value={tableSearch}
                      onChange={(e) => setTableSearch(e.target.value)}
                      placeholder="Filter tables by name or schema…"
                      className="bg-transparent border-none outline-none w-full text-sm font-body text-on-surface p-0 focus:ring-0"
                    />
                  </div>
                  <button type="button" className="bg-surface-container-lowest p-2.5 border border-outline-variant/15 hover:bg-surface-container-low transition-colors">
                    <Icon name="filter_list" size={20} />
                  </button>
                </div>
              </div>

              {/* Table cards grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-6">
                {filteredTables.map((table) => {
                  const isSelected = selectedTableIds.has(table.id);
                  return (
                    <div
                      key={table.id}
                      onClick={() => toggleTable(table.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") toggleTable(table.id); }}
                      className={`bg-surface-container-lowest p-6 relative cursor-pointer transition-all ${
                        isSelected
                          ? "border border-primary shadow-[4px_4px_0px_0px_rgba(47,84,235,0.2)]"
                          : "border border-outline-variant/15 hover:border-outline-variant/40 hover:shadow-brutalist"
                      }`}
                    >
                      {/* Checkbox */}
                      <div className="absolute top-4 right-4">
                        <Icon
                          name={isSelected ? "check_box" : "check_box_outline_blank"}
                          size={22}
                          className={isSelected ? "text-primary" : "text-outline-variant"}
                        />
                      </div>

                      {/* Schema badge */}
                      <div className="mb-4">
                        <span className="inline-block px-2 py-0.5 bg-surface-container-low font-label text-[10px] font-bold uppercase tracking-wider text-on-surface-variant mb-3">
                          Schema: {table.schema}
                        </span>
                        <h3 className="font-headline font-bold text-[length:var(--text-title-md)] text-on-surface flex items-center gap-2">
                          <Icon name="table" size={18} className={isSelected ? "text-primary" : "text-on-surface-variant"} />
                          {table.name}
                        </h3>
                      </div>

                      {/* Stats */}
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

                      {/* Column tags */}
                      {table.tags.length > 0 ? (
                        <div className="mt-4 flex flex-wrap gap-2">
                          {table.tags.map((tag) => (
                            <span key={tag} className="px-2 py-0.5 bg-surface-container-high font-label text-[10px] text-on-surface">
                              {tag}
                            </span>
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

      {/* Sticky bottom action bar */}
      <div className="fixed bottom-0 right-0 left-[calc(var(--sidenav-width)+18rem)] bg-surface-container-lowest border-t border-outline-variant/15 p-4 flex justify-between items-center z-20">
        <div className="flex items-center gap-4">
          <span className="w-10 h-10 bg-surface-container-low flex items-center justify-center text-on-surface font-headline font-bold text-xl">
            {selectedTableIds.size}
          </span>
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest font-bold text-on-surface">
            Tables Selected
          </span>
        </div>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => router.push("/models/domain-models/entities")}
            className="px-6 py-2.5 border border-outline-variant/40 text-on-surface font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest hover:bg-surface-container-low transition-colors"
          >
            Back
          </button>
          <button
            type="button"
            disabled={selectedTableIds.size === 0}
            className="px-6 py-2.5 bg-primary text-on-primary font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Proceed to Events
            <Icon name="arrow_forward" size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}
