"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { mockDatabases } from "@/lib/pipeline-workspace/mock-data";
import type { TableInfo } from "@/lib/pipeline-workspace/types";

export interface SelectedTableInfo {
  db: string;
  schema: string;
  table: TableInfo;
}

interface DatabaseTreeBrowserProps {
  selectedTable: SelectedTableInfo | null;
  onSelectTable: (info: SelectedTableInfo) => void;
  /** Accent color for selected items (default: "primary") */
  accentColor?: "primary" | "secondary";
}

/**
 * Shared database tree browser used by both Source and Target selector modals.
 * Renders a collapsible tree of databases → schemas → tables.
 */
export function DatabaseTreeBrowser({
  selectedTable,
  onSelectTable,
  accentColor = "primary",
}: DatabaseTreeBrowserProps) {
  const [expandedDb, setExpandedDb] = useState<string | null>(
    mockDatabases[0]?.name ?? null,
  );
  const [expandedSchema, setExpandedSchema] = useState<string | null>(null);

  const selectedContainerClass =
    accentColor === "secondary"
      ? "bg-secondary-container text-on-secondary-container"
      : "bg-primary-container text-on-primary-container";
  const selectedIconClass =
    accentColor === "secondary" ? "text-secondary" : "text-primary";
  const dbIconClass =
    accentColor === "secondary" ? "text-secondary" : "text-primary";

  return (
    <div className="flex-1 overflow-y-auto overflow-x-hidden p-2">
      {mockDatabases.map((db) => (
        <div key={db.name}>
          {/* Database level */}
          <button
            type="button"
            onClick={() =>
              setExpandedDb(expandedDb === db.name ? null : db.name)
            }
            className="flex items-center gap-2 w-full px-2 py-1.5 hover:bg-surface-container-high transition-colors"
          >
            <Icon
              name={expandedDb === db.name ? "expand_more" : "chevron_right"}
              size={16}
              className="text-on-surface-variant"
            />
            <Icon name="database" size={16} className={dbIconClass} />
            <span className="font-headline text-sm text-on-surface">
              {db.name}
            </span>
            <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant ml-auto">
              {db.schemas.length} schemas
            </span>
          </button>

          {expandedDb === db.name &&
            db.schemas.map((schema) => (
              <div key={schema.name} className="pl-4">
                {/* Schema level */}
                <button
                  type="button"
                  onClick={() =>
                    setExpandedSchema(
                      expandedSchema === `${db.name}.${schema.name}`
                        ? null
                        : `${db.name}.${schema.name}`,
                    )
                  }
                  className="flex items-center gap-2 w-full px-2 py-1.5 hover:bg-surface-container-high transition-colors"
                >
                  <Icon
                    name={
                      expandedSchema === `${db.name}.${schema.name}`
                        ? "expand_more"
                        : "chevron_right"
                    }
                    size={16}
                    className="text-on-surface-variant"
                  />
                  <Icon name="folder" size={16} className={dbIconClass} />
                  <span className="text-sm text-on-surface">{schema.name}</span>
                  <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant ml-auto">
                    {schema.tables.length} tables
                  </span>
                </button>

                {expandedSchema === `${db.name}.${schema.name}` &&
                  schema.tables.map((table) => {
                    const isSelected =
                      selectedTable?.db === db.name &&
                      selectedTable?.schema === schema.name &&
                      selectedTable?.table.name === table.name;
                    return (
                      <button
                        key={table.name}
                        type="button"
                        onClick={() =>
                          onSelectTable({
                            db: db.name,
                            schema: schema.name,
                            table,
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
                        <span className="text-sm truncate">{table.name}</span>
                        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant ml-auto shrink-0 whitespace-nowrap">
                          {table.rowCount.toLocaleString()} rows ·{" "}
                          {table.columns.length} cols
                        </span>
                      </button>
                    );
                  })}
              </div>
            ))}
        </div>
      ))}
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
