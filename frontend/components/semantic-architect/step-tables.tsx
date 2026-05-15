"use client";

import { useEffect, useState } from "react";
import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";
import { useDataSourcesStore } from "@/stores/data-sources-store";
import { useConnectionIntrospectionStore } from "@/stores/connection-introspection-store";
import { useConnectorsStore } from "@/stores/connectors-store";
import { TableCard } from "@/components/semantic-architect/table-card";
import type { SchemaTable } from "@/lib/semantic-architect/types";

export function StepTables() {
  const tables = useSemanticArchitectStore((s) => s.tables);
  const toggleTableSelection = useSemanticArchitectStore((s) => s.toggleTableSelection);
  const nextStep = useSemanticArchitectStore((s) => s.nextStep);

  // Real data sources from API
  const dataSources = useDataSourcesStore((s) => s.data);
  const fetchDataSources = useDataSourcesStore((s) => s.fetch);

  // Connectors catalog for looking up connector type
  const connectors = useConnectorsStore((s) => s.data);

  // Introspection store for fetching schemas/tables
  const schemas = useConnectionIntrospectionStore((s) => s.schemas);
  const schemasLoading = useConnectionIntrospectionStore((s) => s.schemasLoading);
  const fetchSchemas = useConnectionIntrospectionStore((s) => s.fetchSchemas);
  const introspectionTables = useConnectionIntrospectionStore((s) => s.tables);
  const tablesLoading = useConnectionIntrospectionStore((s) => s.tablesLoading);
  const fetchTables = useConnectionIntrospectionStore((s) => s.fetchTables);

  // Local state
  const [activeDataSourceId, setActiveDataSourceId] = useState<string | null>(null);
  const [activeSchema, setActiveSchema] = useState<string | null>(null);
  const [discoveredTables, setDiscoveredTables] = useState<SchemaTable[]>([]);

  // Fetch data sources on mount
  useEffect(() => {
    fetchDataSources();
  }, [fetchDataSources]);

  // When a data source is selected, fetch its schemas
  useEffect(() => {
    if (!activeDataSourceId) return;
    const ds = dataSources.find((d) => d.id === activeDataSourceId);
    if (!ds) return;

    const dsAny = ds as unknown as Record<string, unknown>;
    const authConfig = (dsAny.auth_config as Record<string, unknown>) ?? {};
    const connectionId = dsAny.connection_id as string | undefined;

    // Find connector type from catalog
    const connector = connectors.find((c) => c.id === connectionId);
    const connectorType = connector?.name?.toLowerCase() ?? "unknown";

    if (Object.keys(authConfig).length > 0) {
      fetchSchemas(connectorType, authConfig);
    }
    setActiveSchema(null);
    setDiscoveredTables([]);
  }, [activeDataSourceId, dataSources, connectors, fetchSchemas]);

  // When a schema is selected, fetch its tables
  useEffect(() => {
    if (!activeDataSourceId || !activeSchema) return;
    const ds = dataSources.find((d) => d.id === activeDataSourceId);
    if (!ds) return;

    const dsAny = ds as unknown as Record<string, unknown>;
    const authConfig = (dsAny.auth_config as Record<string, unknown>) ?? {};
    const connectionId = dsAny.connection_id as string | undefined;

    const connector = connectors.find((c) => c.id === connectionId);
    const connectorType = connector?.name?.toLowerCase() ?? "unknown";

    if (Object.keys(authConfig).length > 0) {
      fetchTables(connectorType, authConfig, activeSchema);
    }
  }, [activeSchema, activeDataSourceId, dataSources, connectors, fetchTables]);

  // Convert introspection tables to SchemaTable format
  useEffect(() => {
    if (!introspectionTables.length) {
      setDiscoveredTables([]);
      return;
    }
    const converted: SchemaTable[] = introspectionTables.map((t, idx) => ({
      id: `${activeDataSourceId}-${activeSchema}-${t.table_name}`,
      name: t.table_name,
      connectionId: activeDataSourceId ?? "",
      columnCount: 0,
      rowCount: "—",
      selected: tables.some((st) => st.id === `${activeDataSourceId}-${activeSchema}-${t.table_name}` && st.selected),
      columns: [],
    }));
    setDiscoveredTables(converted);
  }, [introspectionTables, activeDataSourceId, activeSchema, tables]);

  const selectedCount = tables.filter((t) => t.selected).length;

  // Handle table toggle — add to architect store if not present
  const handleToggle = (table: SchemaTable) => {
    // Check if table exists in the store
    const exists = tables.some((t) => t.id === table.id);
    if (!exists) {
      // Add to store first, then toggle
      const store = useSemanticArchitectStore.getState();
      store.tables = [...store.tables, { ...table, selected: true }];
      useSemanticArchitectStore.setState({ tables: store.tables });
    } else {
      toggleTableSelection(table.id);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left panel — data sources */}
        <nav className="flex w-60 shrink-0 flex-col gap-1 overflow-auto border-r border-outline-variant bg-surface p-3">
          <span className="px-2 py-1 font-label text-[length:var(--text-label-xs)] uppercase tracking-widest text-on-surface-variant mb-1">
            Connections
          </span>
          {dataSources.length === 0 && (
            <span className="px-3 py-2 text-on-surface-variant text-sm">
              No data sources found
            </span>
          )}
          {dataSources.map((ds) => (
            <button
              key={ds.id}
              type="button"
              onClick={() => setActiveDataSourceId(ds.id)}
              className={`px-3 py-2 text-left font-label text-[length:var(--text-label-sm)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                ds.id === activeDataSourceId
                  ? "bg-primary text-on-primary"
                  : "bg-surface-container-low text-on-surface-variant"
              }`}
            >
              {ds.name}
            </button>
          ))}
        </nav>

        {/* Middle panel — schemas */}
        {activeDataSourceId && (
          <nav className="flex w-48 shrink-0 flex-col gap-1 overflow-auto border-r border-outline-variant bg-surface-container-lowest p-3">
            <span className="px-2 py-1 font-label text-[length:var(--text-label-xs)] uppercase tracking-widest text-on-surface-variant mb-1">
              Schemas
            </span>
            {schemasLoading && (
              <span className="px-3 py-2 text-on-surface-variant text-sm">Loading…</span>
            )}
            {!schemasLoading && schemas.length === 0 && (
              <span className="px-3 py-2 text-on-surface-variant text-sm">No schemas found</span>
            )}
            {schemas.map((schema) => (
              <button
                key={schema.schema_name}
                type="button"
                onClick={() => setActiveSchema(schema.schema_name)}
                className={`px-3 py-2 text-left font-label text-[length:var(--text-label-sm)] transition-colors ${
                  schema.schema_name === activeSchema
                    ? "bg-primary text-on-primary"
                    : "bg-surface-container-low text-on-surface-variant"
                }`}
              >
                {schema.schema_name}
              </button>
            ))}
          </nav>
        )}

        {/* Main area — table grid */}
        <div className="flex-1 overflow-auto p-4">
          {!activeDataSourceId && (
            <div className="flex flex-col items-center justify-center h-full text-on-surface-variant">
              <span className="text-4xl mb-2">👆</span>
              <p>Select a connection from the left to browse its tables.</p>
            </div>
          )}
          {activeDataSourceId && !activeSchema && !schemasLoading && schemas.length > 0 && (
            <div className="flex flex-col items-center justify-center h-full text-on-surface-variant">
              <p>Select a schema to view its tables.</p>
            </div>
          )}
          {tablesLoading && (
            <div className="flex items-center justify-center h-full text-on-surface-variant">
              <p>Loading tables…</p>
            </div>
          )}
          {activeSchema && !tablesLoading && discoveredTables.length > 0 && (
            <div className="grid grid-cols-2 gap-3">
              {discoveredTables.map((table) => (
                <TableCard
                  key={table.id}
                  table={table}
                  onToggle={() => handleToggle(table)}
                />
              ))}
            </div>
          )}
          {activeSchema && !tablesLoading && discoveredTables.length === 0 && (
            <div className="flex items-center justify-center h-full text-on-surface-variant">
              <p>No tables found in this schema.</p>
            </div>
          )}
        </div>
      </div>

      {/* Bottom bar */}
      <div className="flex items-center justify-between border-t border-outline-variant bg-surface px-6 py-3">
        <span className="text-on-surface-variant">
          {selectedCount} entities selected
        </span>
        <button
          type="button"
          onClick={nextStep}
          disabled={selectedCount === 0}
          className="bg-primary px-6 py-2 font-label text-on-primary transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50"
        >
          Next
        </button>
      </div>
    </div>
  );
}
