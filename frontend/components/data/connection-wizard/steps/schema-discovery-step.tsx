"use client";

import { useEffect, useMemo } from "react";
import { useConnectionWizardStore } from "@/stores/connection-wizard-store";
import { useConnectionIntrospectionStore } from "@/stores/connection-introspection-store";
import { SchemaTree } from "../schema-tree";
import { Icon } from "@/components/ui/icon";
import type { SourceSchema } from "@/lib/mock/generators/connection-wizard";

// ── SchemaDiscoveryStep ─────────────────────────────────────────────────────

export function SchemaDiscoveryStep() {
  const selectedConnector = useConnectionWizardStore((s) => s.selectedConnector);
  const authConfig = useConnectionWizardStore((s) => s.authConfig);
  const selectedTables = useConnectionWizardStore((s) => s.selectedTables);
  const toggleTableSelection = useConnectionWizardStore((s) => s.toggleTableSelection);

  // Introspection store state
  const fullMetadata = useConnectionIntrospectionStore((s) => s.fullMetadata);
  const fullMetadataLoading = useConnectionIntrospectionStore((s) => s.fullMetadataLoading);
  const fullMetadataRevalidating = useConnectionIntrospectionStore((s) => s.fullMetadataRevalidating);
  const fullMetadataError = useConnectionIntrospectionStore((s) => s.fullMetadataError);
  const fetchFullMetadata = useConnectionIntrospectionStore((s) => s.fetchFullMetadata);
  const recordCounts = useConnectionIntrospectionStore((s) => s.recordCounts);
  const fetchRecordCounts = useConnectionIntrospectionStore((s) => s.fetchRecordCounts);

  // On mount (or when connection changes): check cache first, then revalidate in background.
  // fetchFullMetadata internally handles stale-while-revalidate logic.
  useEffect(() => {
    if (!selectedConnector) return;
    const connectorType = selectedConnector.name.toLowerCase();
    const config = authConfig as Record<string, unknown>;
    fetchFullMetadata(connectorType, config);
    fetchRecordCounts(connectorType, config);
  }, [selectedConnector, authConfig, fetchFullMetadata, fetchRecordCounts]);

  // Transform API response into SourceSchema[] format for SchemaTree
  const schemas: SourceSchema[] = useMemo(() => {
    if (!fullMetadata || !fullMetadata.schemas) return [];

    return fullMetadata.schemas.map((schema) => ({
      id: schema.schema_name,
      name: schema.schema_name,
      tables: schema.tables.map((table) => ({
        id: `${schema.schema_name}.${table.table_name}`,
        name: table.table_name,
        schema: schema.schema_name,
        recordCount: recordCounts[`${schema.schema_name}.${table.table_name}`] ?? null,
        columns: table.columns.map((col) => ({
          id: `${schema.schema_name}.${table.table_name}.${col.column_name}`,
          name: col.column_name,
          dataType: col.data_type,
          nullable: col.is_nullable,
          isPrimaryKey: col.is_primary_key,
        })),
      })),
    }));
  }, [fullMetadata, recordCounts]);

  const handleTableSelect = (tableId: string) => toggleTableSelection(tableId);
  const handleTableDeselect = (tableId: string) => toggleTableSelection(tableId);

  return (
    <div className="p-6">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h3 className="font-headline text-[length:var(--text-headline-sm)] font-bold text-on-surface">
            Discover Source Schema
          </h3>
          <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mt-1">
            Browse available schemas and select the tables you want to connect.
          </p>
        </div>

        {/* Subtle background-refresh indicator — only shown when serving cached data */}
        {fullMetadataRevalidating && (
          <div className="flex items-center gap-1.5 shrink-0 px-2 py-1 bg-surface-container-low border border-outline-variant/30 rounded-md text-on-surface-variant">
            <Icon name="sync" size={13} className="animate-spin text-primary" />
            <span className="text-xs font-medium">Refreshing</span>
          </div>
        )}
      </div>

      {/* Selection summary */}
      {selectedTables.length > 0 && (
        <div className="mb-4 px-3 py-2 bg-primary/5 border border-primary/20 rounded-lg font-body text-[length:var(--text-body-sm)] text-primary">
          {selectedTables.length} {selectedTables.length === 1 ? "table" : "tables"} selected
        </div>
      )}

      {/* Full loading state — only on cache miss (first time for this connection) */}
      {fullMetadataLoading && (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <div className="animate-spin mb-3">
            <Icon name="progress_activity" size={32} className="text-primary" />
          </div>
          <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant">
            Discovering schemas...
          </p>
          <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mt-1">
            Connecting to database and fetching metadata.
          </p>
        </div>
      )}

      {/* Error state */}
      {!fullMetadataLoading && fullMetadataError && (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <Icon name="error" size={32} className="text-error mb-3" />
          <p className="font-body text-[length:var(--text-body-md)] text-error">
            Failed to discover schemas
          </p>
          <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mt-1">
            {fullMetadataError}
          </p>
          <button
            type="button"
            onClick={() => {
              if (!selectedConnector) return;
              fetchFullMetadata(
                selectedConnector.name.toLowerCase(),
                authConfig as Record<string, unknown>
              );
            }}
            className="mt-4 px-4 py-2 text-sm font-medium border border-outline-variant rounded-lg hover:bg-surface-container transition-colors"
          >
            Retry
          </button>
        </div>
      )}

      {/* Schema tree — shown immediately when cached data is available, even during background refresh */}
      {!fullMetadataLoading && !fullMetadataError && (
        <SchemaTree
          schemas={schemas}
          selectedTables={selectedTables}
          onTableSelect={handleTableSelect}
          onTableDeselect={handleTableDeselect}
        />
      )}
    </div>
  );
}
