"use client";

import { useState, useMemo } from "react";
import { Icon } from "@/components/ui/icon";
import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";

export function SchemaBrowser() {
  const tables = useSemanticArchitectStore((s) => s.tables);
  const schemaSearchQuery = useSemanticArchitectStore((s) => s.schemaSearchQuery);
  const setSchemaSearchQuery = useSemanticArchitectStore((s) => s.setSchemaSearchQuery);
  const [expandedTables, setExpandedTables] = useState<Set<string>>(new Set());

  // Derive schema from selected tables in Step 1
  const selectedTables = useMemo(
    () => tables.filter((t) => t.selected),
    [tables],
  );

  const toggleExpand = (name: string) => {
    setExpandedTables((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  const query = schemaSearchQuery.toLowerCase();

  return (
    <div className="flex h-full flex-col">
      {/* Search input */}
      <div className="border-b border-outline-variant p-3">
        <div className="flex items-center gap-2 border border-outline-variant bg-surface-container-lowest px-3 py-2">
          <Icon name="search" size={18} className="text-on-surface-variant" />
          <input
            type="text"
            placeholder="Search columns…"
            value={schemaSearchQuery}
            onChange={(e) => setSchemaSearchQuery(e.target.value)}
            className="flex-1 bg-transparent text-on-surface placeholder:text-on-surface-variant focus:outline-none"
          />
        </div>
      </div>

      {/* Table list */}
      <div className="flex-1 overflow-auto p-2">
        {selectedTables.length === 0 && (
          <p className="px-2 py-4 text-[length:var(--text-body-sm)] text-on-surface-variant">
            No tables selected. Go to Step 1 to select tables.
          </p>
        )}
        {selectedTables.map((table) => {
          const filteredColumns = query
            ? table.columns.filter((c) => c.name.toLowerCase().includes(query))
            : table.columns;

          if (query && filteredColumns.length === 0) return null;

          const isExpanded = expandedTables.has(table.name);

          return (
            <div key={table.id} className="mb-1">
              <button
                type="button"
                onClick={() => toggleExpand(table.name)}
                className="flex w-full items-center gap-2 px-2 py-1.5 text-left font-label text-on-surface transition-colors hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <Icon
                  name={isExpanded ? "expand_more" : "chevron_right"}
                  size={18}
                />
                <span>{table.name}</span>
              </button>

              {isExpanded && (
                <ul className="ml-7 space-y-0.5">
                  {filteredColumns.map((col) => (
                    <li
                      key={col.name}
                      className="flex items-center justify-between px-2 py-1 text-[length:var(--text-body-sm)]"
                    >
                      <span className="text-on-surface">{col.name}</span>
                      <span className="bg-surface-container-high px-2 py-0.5 font-mono text-[length:var(--text-label-sm)] text-on-surface-variant">
                        {col.type}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
