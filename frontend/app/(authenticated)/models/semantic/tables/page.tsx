"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { useDataSourcesStore } from "@/stores/data-sources-store";
import { useSemanticModelStore, type SemanticTable } from "@/stores/semantic-model-store";
import { useSearchParams, useRouter } from "next/navigation";
import { SemanticWizardStepper } from "@/components/semantic-architect/semantic-wizard-stepper";
import {
  TABLE_COLUMNS,
  getColumns,
  generateMockTables,
  type MockTable,
} from "@/lib/semantic-architect/mock-data/wizard-pages";

// ── Page ─────────────────────────────────────────────────────────────────────

export default function SemanticTablesPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const urlMode = searchParams.get("mode");
  const isNewMode = urlMode === "new";
  const isEditMode = urlMode === "edit";
  const isWizardMode = isNewMode || isEditMode;

  const connections = useDataSourcesStore((s) => s.data);
  const wizardActive = useSemanticModelStore((s) => s.wizardActive);
  const wizardConnectionId = useSemanticModelStore((s) => s.wizardConnectionId);
  const wizardTableIds = useSemanticModelStore((s) => s.wizardTableIds);
  const wizardModelId = useSemanticModelStore((s) => s.wizardModelId);
  const wizardModelName = useSemanticModelStore((s) => s.wizardModelName);
  const setWizardConnection = useSemanticModelStore((s) => s.setWizardConnection);
  const setWizardModelName = useSemanticModelStore((s) => s.setWizardModelName);

  const [tableSearch, setTableSearch] = useState("");

  useEffect(() => {
    if (isNewMode && !wizardActive) {
      useSemanticModelStore.getState().startWizard();
    }
  }, [isNewMode, wizardActive]);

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

  // ── Auto-persist selected tables to modelTables whenever selection changes ──
  // Uses getState() for all writes so the effect doesn't re-subscribe to store
  // updates and cause an infinite loop.
  useEffect(() => {
    const modelId = wizardModelId;
    if (!modelId || mockTables.length === 0) return;

    const connName = selectedConnection?.name ?? "Unknown";
    const selectedMock = mockTables.filter((t) => wizardTableIds.has(t.id));

    // Only persist when the user has selected at least one table.
    // Never overwrite previously saved tables with an empty array — that would
    // wipe data when the user navigates back and the connection hasn't loaded yet.
    if (selectedMock.length === 0) return;

    const semanticTables: SemanticTable[] = selectedMock.map((t) => ({
      id: t.id,
      name: t.name,
      schema: t.schema,
      connectionName: connName,
      columnCount: t.columns,
      rows: t.rows,
      columns: t.columnNames,
    }));

    // Read + write via getState() — never triggers reactive re-renders in this effect
    const { data, create, setModelTables } = useSemanticModelStore.getState();
    if (!data.find((d) => d.id === modelId)) {
      create({
        id: modelId,
        name: wizardModelName,
        description: `Semantic model with ${semanticTables.length} tables`,
        entityCount: semanticTables.length,
        status: "draft",
      });
    }
    setModelTables(modelId, semanticTables);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wizardTableIds, mockTables, wizardModelId, wizardModelName, selectedConnection?.name]);

  const toggleTable = useCallback(
    (id: string) => useSemanticModelStore.getState().toggleWizardTable(id),
    [],
  );

  if (!isWizardMode) {
    return (
      <div className="flex items-center justify-center h-full p-[var(--content-padding)]">
        <div className="text-center">
          <Icon name="table_chart" size={48} className="text-on-surface-variant/40 mb-4 mx-auto" />
          <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant mb-4">
            Use the sidebar to navigate to a model&apos;s entities, or create a new model.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-var(--topbar-height))] overflow-hidden -mx-[var(--content-padding)] -mb-[var(--content-padding)]">
      <div className="shrink-0">
        <SemanticWizardStepper currentStep={1} />
      </div>

      {/* Model name header */}
      <div className="px-8 py-3 border-b border-outline-variant/15 bg-surface-container-lowest shrink-0">
        <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">
          Model Name
        </label>
        <input
          type="text"
          value={wizardModelName}
          onChange={(e) => setWizardModelName(e.target.value)}
          className="font-headline text-[length:var(--text-headline-lg)] text-on-surface bg-transparent border-0 border-b-2 border-outline-variant focus:border-primary outline-none w-full max-w-2xl p-0 pb-1 transition-colors"
        />
      </div>

      {/* Two-column layout */}
      <div className="flex flex-1 overflow-hidden">
        {/* Connections sidebar */}
        <aside className="w-72 border-r border-outline-variant/15 bg-surface-container-lowest flex flex-col overflow-y-auto shrink-0">
          <div className="p-6 border-b border-outline-variant/15 sticky top-0 bg-surface-container-lowest z-10">
            <h2 className="font-headline text-lg font-bold mb-4 text-on-surface">Connections</h2>
            <button
              type="button"
              disabled
              className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-primary/10 text-primary border border-primary/20 font-label text-sm uppercase tracking-wider opacity-50 cursor-not-allowed"
            >
              <Icon name="add" size={18} />
              Add Connection
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-2">
            {connections.map((conn) => {
              const isActive = conn.id === wizardConnectionId;
              return (
                <button key={conn.id} type="button"
                  onClick={() => { setWizardConnection(conn.id); setTableSearch(""); }}
                  className={`w-full text-left bg-surface-container-lowest p-3 cursor-pointer transition-all relative ${
                    isActive
                      ? "border border-outline-variant/40 shadow-brutalist"
                      : "border border-outline-variant/15 hover:border-outline-variant/40"
                  }`}>
                  {isActive && <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary" />}
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2">
                      <Icon name="storage" size={16} className={isActive ? "text-primary" : "text-on-surface-variant"} />
                      <h3 className="font-bold text-sm text-on-surface truncate">{conn.name}</h3>
                    </div>
                    {isActive && <span className="w-2 h-2 bg-primary" />}
                  </div>
                  <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mb-1.5">
                    {conn.connectorType} · {conn.owner.split("@")[0]}
                  </p>
                  <div className="flex items-center gap-1.5">
                    <span className="px-1.5 py-0.5 bg-surface-container-high font-label text-[10px] font-bold uppercase tracking-wider text-on-surface">
                      {isActive && mockTables.length > 0 ? mockTables.length : Math.floor(conn.recordCount / 5000) + 3} Tables
                    </span>
                    <span className="px-1.5 py-0.5 bg-surface-container-high font-label text-[10px] font-bold uppercase tracking-wider text-on-surface">
                      {conn.transferRate}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Table selection canvas */}
        <section className="flex-1 overflow-y-auto bg-surface">
          <div className="max-w-5xl mx-auto w-full p-8 md:p-12 flex flex-col gap-12">
            {selectedConnection ? (
              <>
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
                  <div>
                    <h2 className="font-headline text-[length:var(--text-headline-sm)] text-on-surface mb-0.5">
                      {selectedConnection.name} Tables
                    </h2>
                    <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                      Select tables to include in the semantic model
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="relative bg-surface-container-lowest border-b-2 border-outline-variant focus-within:border-primary transition-colors flex items-center px-3 py-2 w-64">
                      <Icon name="search" size={16} className="text-on-surface-variant mr-2" />
                      <input type="text" value={tableSearch} onChange={(e) => setTableSearch(e.target.value)}
                        placeholder="Filter tables…"
                        className="bg-transparent border-none outline-none w-full text-sm font-body text-on-surface p-0 focus:ring-0" />
                    </div>
                    <span className="px-3 py-1.5 bg-primary/10 font-label text-[length:var(--text-label-sm)] text-primary font-bold">
                      {wizardTableIds.size} selected
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
                  {filteredTables.map((table) => {
                    const isSelected = wizardTableIds.has(table.id);
                    return (
                      <div key={table.id} onClick={() => toggleTable(table.id)} role="button" tabIndex={0}
                        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") toggleTable(table.id); }}
                        className={`bg-surface-container-lowest p-4 relative cursor-pointer transition-all ${
                          isSelected
                            ? "border border-primary shadow-[4px_4px_0px_0px_rgba(47,84,235,0.2)]"
                            : "border border-outline-variant/15 hover:border-outline-variant/40 hover:shadow-brutalist"
                        }`}>
                        <div className="absolute top-3 right-3">
                          <Icon name={isSelected ? "check_box" : "check_box_outline_blank"} size={20}
                            className={isSelected ? "text-primary" : "text-outline-variant"} />
                        </div>
                        <div className="mb-3">
                          <span className="inline-block px-2 py-0.5 bg-surface-container-low font-label text-[10px] font-bold uppercase tracking-wider text-on-surface-variant mb-2">
                            Schema: {table.schema}
                          </span>
                          <h3 className="font-headline font-bold text-[length:var(--text-title-sm)] text-on-surface flex items-center gap-2 truncate">
                            <Icon name="table" size={16} className={isSelected ? "text-primary" : "text-on-surface-variant"} />
                            {table.name}
                          </h3>
                        </div>
                        <div className="grid grid-cols-2 gap-3 pt-3 border-t border-outline-variant/15">
                          <div>
                            <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mb-0.5">Rows</p>
                            <p className="font-bold text-on-surface text-sm">{table.rows}</p>
                          </div>
                          <div>
                            <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mb-0.5">Columns</p>
                            <p className="font-bold text-on-surface text-sm">{table.columns}</p>
                          </div>
                        </div>
                        {table.tags.length > 0 ? (
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {table.tags.map((tag) => (
                              <span key={tag} className="px-2 py-0.5 bg-surface-container-high font-label text-[10px] text-on-surface">{tag}</span>
                            ))}
                          </div>
                        ) : (
                          <p className="mt-3 font-label text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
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
