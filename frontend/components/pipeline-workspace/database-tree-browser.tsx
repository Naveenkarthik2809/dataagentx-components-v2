"use client";

import { useState, useEffect } from "react";
import { Icon } from "@/components/ui/icon";
import { useConnectionIntrospectionStore } from "@/stores/connection-introspection-store";
import type { SchemaWithTables } from "@/stores/connection-introspection-store";
import type { TableInfo, ColumnDef } from "@/lib/pipeline-workspace/types";

export interface SelectedTableInfo {
  db: string;
  schema: string;
  table: TableInfo;
}

interface DatabaseTreeBrowserProps {
  connectorType: string;
  authConfig: Record<string, unknown>;
  selectedTable: SelectedTableInfo | null;
  onSelectTable: (info: SelectedTableInfo) => void;
  /** Accent color for selected items (default: "primary") */
  accentColor?: "primary" | "secondary";
  /** Connector name to display as the top-level tree node (defaults to "Database") */
  connectorName?: string;
}

/**
 * Shared database tree browser used by both Source and Target selector modals.
 * Fetches real schema data via the introspection API and renders a collapsible
 * tree of schemas → tables.
 */
export function DatabaseTreeBrowser({
  connectorType,
  authConfig,
  selectedTable,
  onSelectTable,
  accentColor = "primary",
  connectorName,
}: DatabaseTreeBrowserProps) {
  const {
    fullMetadata,
    fullMetadataLoading,
    fullMetadataError,
    fetchFullMetadata,
  } = useConnectionIntrospectionStore();

  const [expandedSchema, setExpandedSchema] = useState<string | null>(null);

  // Fetch full metadata on mount or when connector/auth changes
  useEffect(() => {
    if (connectorType && Object.keys(authConfig).length > 0) {
      fetchFullMetadata(connectorType, authConfig);
    }
  }, [connectorType, authConfig, fetchFullMetadata]);

  // Auto-expand first schema when data loads
  useEffect(() => {
    if (fullMetadata?.schemas && fullMetadata.schemas.length > 0 && !expandedSchema) {
      setExpandedSchema(fullMetadata.schemas[0].schema_name);
    }
  }, [fullMetadata, expandedSchema]);

  const displayDbName = connectorName || "Database";

  const selectedContainerClass =
    accentColor === "secondary"
      ? "bg-secondary-container text-on-secondary-container"
      : "bg-primary-container text-on-primary-container";
  const selectedIconClass =
    accentColor === "secondary" ? "text-secondary" : "text-primary";
  const dbIconClass =
    accentColor === "secondary" ? "text-secondary" : "text-primary";

  // Loading state
  if (fullMetadataLoading) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <Icon name="sync" size={24} className="text-on-surface-variant animate-spin mx-auto" />
          <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
            Loading database schema…
          </p>
        </div>
      </div>
    );
  }

  // Error state
  if (fullMetadataError) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <Icon name="error" size={24} className="text-error mx-auto" />
          <p className="font-body text-[length:var(--text-body-sm)] text-error">
            Failed to load schema
          </p>
          <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
            {fullMetadataError}
          </p>
          <button
            type="button"
            onClick={() => fetchFullMetadata(connectorType, authConfig)}
            className="mt-2 px-3 py-1 border border-outline-variant text-[length:var(--text-label-sm)] font-label text-on-surface hover:bg-surface-container-high transition-colors"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  // Empty state
  if (!fullMetadata || !fullMetadata.schemas || fullMetadata.schemas.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <Icon name="folder_off" size={24} className="text-on-surface-variant mx-auto" />
          <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
            No schemas found for this connection.
          </p>
        </div>
      </div>
    );
  }

  // Map introspection data to the tree
  const schemas = fullMetadata.schemas;

  return (
    <div className="flex-1 overflow-y-auto overflow-x-hidden p-2">
      {/* Database level (single entry based on connection) */}
      <div>
        <div className="flex items-center gap-2 w-full px-2 py-1.5">
          <Icon name="database" size={16} className={dbIconClass} />
          <span className="font-headline text-sm text-on-surface">
            {displayDbName}
          </span>
          <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant ml-auto">
            {schemas.length} schema{schemas.length !== 1 ? "s" : ""}
          </span>
        </div>

        {schemas.map((schema: SchemaWithTables) => (
          <div key={schema.schema_name} className="pl-4">
            {/* Schema level */}
            <button
              type="button"
              onClick={() =>
                setExpandedSchema(
                  expandedSchema === schema.schema_name
                    ? null
                    : schema.schema_name,
                )
              }
              className="flex items-center gap-2 w-full px-2 py-1.5 hover:bg-surface-container-high transition-colors"
            >
              <Icon
                name={
                  expandedSchema === schema.schema_name
                    ? "expand_more"
                    : "chevron_right"
                }
                size={16}
                className="text-on-surface-variant"
              />
              <Icon name="folder" size={16} className={dbIconClass} />
              <span className="text-sm text-on-surface">{schema.schema_name}</span>
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant ml-auto">
                {schema.tables.length} table{schema.tables.length !== 1 ? "s" : ""}
              </span>
            </button>

            {expandedSchema === schema.schema_name &&
              schema.tables.map((table) => {
                // Map introspection columns to ColumnDef
                const columns: ColumnDef[] = table.columns.map((col) => ({
                  name: col.column_name,
                  type: col.data_type,
                  nullable: col.is_nullable,
                  isPii: false,
                  isPrimaryKey: col.is_primary_key,
                }));

                const tableInfo: TableInfo = {
                  name: table.table_name,
                  rowCount: 0, // Not available from introspection
                  columns,
                };

                const isSelected =
                  selectedTable?.db === displayDbName &&
                  selectedTable?.schema === schema.schema_name &&
                  selectedTable?.table.name === table.table_name;

                return (
                  <button
                    key={table.table_name}
                    type="button"
                    onClick={() =>
                      onSelectTable({
                        db: displayDbName,
                        schema: schema.schema_name,
                        table: tableInfo,
                      })
                    }
                    className={`flex items-center gap-2 w-full pl-4 px-2 py-1.5 transition-colors ${
                      isSelected
                        ? selectedContainerClass
                        : "hover:bg-surface-container-high"
                    }`}
                  >
                    <Icon
                      name="table_chart"
                      size={16}
                      className={
                        isSelected
                          ? selectedIconClass
                          : "text-on-surface-variant"
                      }
                    />
                    <span className="text-sm truncate">{table.table_name}</span>
                    <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant ml-auto shrink-0 whitespace-nowrap">
                      {table.columns.length} col{table.columns.length !== 1 ? "s" : ""}
                    </span>
                  </button>
                );
              })}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Shows column chips for a selected table */
export function SelectedTablePreview({
  selectedTable,
}: {
  selectedTable: SelectedTableInfo;
}) {
  return (
    <div className="border-t border-outline-variant px-4 py-3 bg-surface-container-low">
      <div className="flex items-center justify-between mb-2">
        <span className="font-headline text-sm text-on-surface">
          {selectedTable.db}.{selectedTable.schema}.
          {selectedTable.table.name}
        </span>
        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          {selectedTable.table.columns.length} columns
        </span>
      </div>
      <div className="flex flex-wrap gap-1 mb-3">
        {selectedTable.table.columns.map((col) => (
          <span
            key={col.name}
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-xs font-mono ${
              col.isPii
                ? "bg-error-container text-on-error-container"
                : "bg-surface-container-high text-on-surface-variant"
            }`}
          >
            {col.isPii && <Icon name="shield" size={10} />}
            {col.name}
          </span>
        ))}
      </div>
    </div>
  );
}
