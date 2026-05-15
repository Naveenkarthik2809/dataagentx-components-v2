"use client";

import { useCallback, useEffect, useMemo } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { useDataSourcesStore } from "@/stores/data-sources-store";
import { useSemanticModelStore, type SemanticTable } from "@/stores/semantic-model-store";
import { useSearchParams } from "next/navigation";
import { SemanticWizardStepper } from "@/components/semantic-architect/semantic-wizard-stepper";

// ── Page ─────────────────────────────────────────────────────────────────────

export default function SemanticTablesPage() {
  const searchParams = useSearchParams();
  const urlMode = searchParams.get("mode");
  const isNewMode = urlMode === "new";
  const isEditMode = urlMode === "edit";
  const isWizardMode = isNewMode || isEditMode;

  const connections = useDataSourcesStore((s) => s.data);
  const fetchConnections = useDataSourcesStore((s) => s.fetch);

  const wizardActive = useSemanticModelStore((s) => s.wizardActive);
  const wizardConnectionId = useSemanticModelStore((s) => s.wizardConnectionId);
  const wizardTableIds = useSemanticModelStore((s) => s.wizardTableIds);
  const wizardModelId = useSemanticModelStore((s) => s.wizardModelId);
  const wizardModelName = useSemanticModelStore((s) => s.wizardModelName);
  const wizardSchemas = useSemanticModelStore((s) => s.wizardSchemas);
  const wizardSchemaTables = useSemanticModelStore((s) => s.wizardSchemaTables);
  const wizardSelectedSchema = useSemanticModelStore((s) => s.wizardSelectedSchema);
  const wizardFetchingSchemas = useSemanticModelStore((s) => s.wizardFetchingSchemas);
  const wizardRevalidatingSchemas = useSemanticModelStore((s) => s.wizardRevalidatingSchemas);
  const wizardFetchError = useSemanticModelStore((s) => s.wizardFetchError);
  const wizardStepSaveError = useSemanticModelStore((s) => s.wizardStepSaveError);

  const setWizardConnection = useSemanticModelStore((s) => s.setWizardConnection);
  const setWizardModelName = useSemanticModelStore((s) => s.setWizardModelName);
  const setWizardSelectedSchema = useSemanticModelStore((s) => s.setWizardSelectedSchema);

  // Boot: start wizard and load connections
  useEffect(() => {
    if (isNewMode && !wizardActive) {
      useSemanticModelStore.getState().startWizard();
    }
  }, [isNewMode, wizardActive]);

  useEffect(() => {
    if (connections.length === 0) fetchConnections();
  }, [connections.length, fetchConnections]);

  // Fetch schemas whenever connection changes
  useEffect(() => {
    if (wizardConnectionId) {
      useSemanticModelStore.getState().fetchWizardSchemas(wizardConnectionId);
    }
  }, [wizardConnectionId]);

  const selectedConnection = useMemo(
    () => connections.find((c) => c.id === wizardConnectionId) ?? null,
    [connections, wizardConnectionId],
  );

  const currentTables = useMemo(
    () => (wizardSelectedSchema ? (wizardSchemaTables[wizardSelectedSchema] ?? []) : []),
    [wizardSchemaTables, wizardSelectedSchema],
  );

  // Keep local Zustand state in sync with table selection (backend save happens on NEXT)
  useEffect(() => {
    const modelId = wizardModelId;
    if (!modelId || wizardTableIds.size === 0) return;

    const connName = selectedConnection?.name ?? "Unknown";
    const allTables = Object.values(wizardSchemaTables).flat();
    const selected = allTables.filter((t) => wizardTableIds.has(t.id));
    if (selected.length === 0) return;

    const semanticTables: SemanticTable[] = selected.map((t) => ({
      id: t.id,
      name: t.table_name,
      schema: t.schema,
      connectionName: connName,
      columnCount: t.columns.length,
      rows: "—",
      columns: t.columns.map((c) => c.column_name),
      columnData: t.columns.map((c) => ({
        name: c.column_name,
        data_type: c.data_type ?? "text",
        is_primary_key: c.is_primary_key ?? false,
      })),
    }));

    useSemanticModelStore.getState().setModelTables(modelId, semanticTables);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wizardTableIds, wizardSchemaTables, wizardModelId, selectedConnection?.name]);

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

      {/* Save error banner */}
      {wizardStepSaveError && (
        <div className="px-8 py-2 bg-error/10 border-b border-error/20 flex items-center gap-2">
          <Icon name="error_outline" size={16} className="text-error shrink-0" />
          <p className="font-body text-sm text-error flex-1">{wizardStepSaveError}</p>
          <button
            type="button"
            onClick={() => useSemanticModelStore.setState({ wizardStepSaveError: null })}
            className="text-error/70 hover:text-error transition-colors"
          >
            <Icon name="close" size={14} />
          </button>
        </div>
      )}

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
        <aside className="w-64 border-r border-outline-variant/15 bg-surface-container-lowest flex flex-col overflow-y-auto shrink-0">
          <div className="px-4 pt-2 pb-3 border-b border-outline-variant/15 sticky top-0 bg-surface-container-lowest z-10">
            <h2 className="font-headline text-base font-bold mb-3 text-on-surface">Connections</h2>
            <Link
              href="/data/connections"
              className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-primary/10 text-primary border border-primary/20 font-label text-xs uppercase tracking-wider hover:bg-primary/20 transition-colors"
            >
              <Icon name="add" size={16} />
              Add Connection
            </Link>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-2">
            {connections.length === 0 && (
              <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant text-center py-6">
                No connections found
              </p>
            )}
            {connections.map((conn) => {
              const isActive = conn.id === wizardConnectionId;
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              const tableCount = Object.values((isActive ? wizardSchemaTables : {}) as Record<string, unknown[]>).reduce((n, arr) => n + arr.length, 0);
              return (
                <button key={conn.id} type="button"
                  onClick={() => {
                    if (isEditMode && isActive) {
                      // In edit mode, clicking the already-selected connection just
                      // refreshes schema without resetting the pre-loaded table selections.
                      useSemanticModelStore.getState().fetchWizardSchemas(conn.id);
                    } else {
                      setWizardConnection(conn.id);
                    }
                  }}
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
                    {conn.connectorType || conn.type}
                  </p>
                  {isActive && tableCount > 0 && (
                    <span className="px-1.5 py-0.5 bg-surface-container-high font-label text-[10px] font-bold uppercase tracking-wider text-on-surface">
                      {tableCount} Tables
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </aside>

        {/* Table selection canvas */}
        <section className="flex-1 overflow-y-auto bg-surface">
          <div className="w-full p-[5px] flex flex-col gap-3">
            {!selectedConnection ? (
              <div className="flex items-center justify-center py-24">
                <div className="text-center">
                  <Icon name="touch_app" size={48} className="text-on-surface-variant/40 mb-4 mx-auto" />
                  <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant">
                    Select a connection from the left to browse its tables.
                  </p>
                </div>
              </div>
            ) : wizardFetchingSchemas ? (
              <div className="flex items-center justify-center py-24">
                <div className="text-center">
                  <Icon name="sync" size={40} className="text-primary mb-3 mx-auto animate-spin" />
                  <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                    Loading schemas…
                  </p>
                </div>
              </div>
            ) : wizardFetchError ? (
              <div className="flex items-center justify-center py-24">
                <div className="text-center">
                  <Icon name="error_outline" size={40} className="text-error mb-3 mx-auto" />
                  <p className="font-body text-sm text-error mb-1">{wizardFetchError}</p>
                  <button
                    type="button"
                    onClick={() => useSemanticModelStore.getState().fetchWizardSchemas(wizardConnectionId!)}
                    className="font-label text-[10px] uppercase tracking-widest text-primary underline"
                  >
                    Retry
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Header */}
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-2 px-3 pt-3">
                  <div>
                    <h2 className="font-headline text-[length:var(--text-headline-sm)] text-on-surface mb-0.5">
                      {selectedConnection.name}
                    </h2>
                    <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                      Select tables to include in the semantic model
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {wizardRevalidatingSchemas && (
                      <div className="flex items-center gap-1.5 px-2 py-1 bg-surface-container-low border border-outline-variant/30 text-on-surface-variant">
                        <Icon name="sync" size={12} className="animate-spin text-primary" />
                        <span className="font-label text-[10px] uppercase tracking-widest">Refreshing</span>
                      </div>
                    )}
                    <span className="px-3 py-1.5 bg-primary/10 font-label text-[length:var(--text-label-sm)] text-primary font-bold">
                      {wizardTableIds.size} selected
                    </span>
                  </div>
                </div>

                {/* Schema tabs */}
                {wizardSchemas.length > 0 && (
                  <div className="flex items-center gap-1 px-3 flex-wrap">
                    {wizardSchemas.map((schema) => (
                      <button
                        key={schema}
                        type="button"
                        onClick={() => setWizardSelectedSchema(schema)}
                        className={`px-3 py-1 font-label text-[10px] uppercase tracking-wider border transition-colors ${
                          wizardSelectedSchema === schema
                            ? "bg-primary text-on-primary border-primary"
                            : "bg-surface-container-lowest text-on-surface-variant border-outline-variant/30 hover:border-primary/50"
                        }`}
                      >
                        {schema}
                        <span className="ml-1.5 opacity-70">({(wizardSchemaTables[schema] ?? []).length})</span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Tables grid */}
                {currentTables.length === 0 ? (
                  <div className="flex items-center justify-center py-16">
                    <div className="text-center">
                      <Icon name="table_chart" size={40} className="text-on-surface-variant/40 mb-3 mx-auto" />
                      <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
                        No tables in this schema
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 px-3 pb-6">
                    {currentTables.map((table) => {
                      const isSelected = wizardTableIds.has(table.id);
                      const pkCols = table.columns.filter((c) => c.is_primary_key);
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
                              {table.table_type === "VIEW" ? "View" : "Table"} · {table.schema}
                            </span>
                            <h3 className="font-headline font-bold text-[length:var(--text-title-sm)] text-on-surface flex items-center gap-2 truncate">
                              <Icon name="table" size={16} className={isSelected ? "text-primary" : "text-on-surface-variant"} />
                              {table.table_name}
                            </h3>
                          </div>
                          <div className="grid grid-cols-2 gap-3 pt-3 border-t border-outline-variant/15">
                            <div>
                              <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mb-0.5">Columns</p>
                              <p className="font-bold text-on-surface text-sm">{table.columns.length}</p>
                            </div>
                            <div>
                              <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mb-0.5">PKs</p>
                              <p className="font-bold text-on-surface text-sm">{pkCols.length}</p>
                            </div>
                          </div>
                          {table.columns.length > 0 && (
                            <div className="mt-3 flex flex-wrap gap-1">
                              {table.columns.slice(0, 4).map((c) => (
                                <span key={c.column_name}
                                  className={`px-1.5 py-0.5 font-label text-[9px] uppercase tracking-wide ${
                                    c.is_primary_key
                                      ? "bg-primary/10 text-primary font-bold"
                                      : "bg-surface-container-high text-on-surface-variant"
                                  }`}>
                                  {c.column_name}
                                </span>
                              ))}
                              {table.columns.length > 4 && (
                                <span className="px-1.5 py-0.5 bg-surface-container-high font-label text-[9px] text-on-surface-variant">
                                  +{table.columns.length - 4}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
