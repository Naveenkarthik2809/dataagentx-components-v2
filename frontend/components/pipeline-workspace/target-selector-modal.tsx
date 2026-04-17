"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { mockDatabases } from "@/lib/pipeline-workspace/mock-data";
import type { TableInfo } from "@/lib/pipeline-workspace/types";

export function TargetSelectorModal() {
  const { targetModalOpen, setTargetModalOpen, addNode, nodes } = useWorkspaceStore();
  const [expandedDb, setExpandedDb] = useState<string | null>(mockDatabases[0]?.name ?? null);
  const [expandedSchema, setExpandedSchema] = useState<string | null>(null);
  const [selectedTable, setSelectedTable] = useState<{ db: string; schema: string; table: TableInfo } | null>(null);

  if (!targetModalOpen) return null;

  const handleAddTarget = () => {
    if (!selectedTable) return;
    const maxX = nodes.length > 0 ? Math.max(...nodes.map((n) => n.position.x + n.width)) + 60 : 800;
    const avgY = nodes.length > 0 ? nodes.reduce((sum, n) => sum + n.position.y, 0) / nodes.length : 180;
    addNode("model", { x: maxX, y: avgY }, selectedTable.table.name, {
      database: selectedTable.db,
      schema: selectedTable.schema,
      table: selectedTable.table.name,
      materialization: "table",
      targetSchema: selectedTable.schema as "raw" | "staging" | "intermediate" | "marts",
    });
    setTargetModalOpen(false);
    setSelectedTable(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-surface/80 backdrop-blur-sm" onClick={() => setTargetModalOpen(false)} />

      <div className="relative bg-surface-container-lowest border border-outline-variant shadow-brutalist w-full max-w-xl max-h-[80vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-outline-variant">
          <div className="flex items-center gap-2">
            <Icon name="cloud_upload" size={20} className="text-secondary" />
            <h2 className="font-headline text-[length:var(--text-title-md)] text-on-surface">Select Target Table</h2>
          </div>
          <button type="button" onClick={() => setTargetModalOpen(false)} className="p-1 hover:bg-surface-container-high transition-colors" aria-label="Close">
            <Icon name="close" size={18} />
          </button>
        </div>

        {/* Database tree */}
        <div className="flex-1 overflow-y-auto p-2">
          {mockDatabases.map((db) => (
            <div key={db.name}>
              <button
                type="button"
                onClick={() => setExpandedDb(expandedDb === db.name ? null : db.name)}
                className="flex items-center gap-2 w-full px-2 py-1.5 hover:bg-surface-container-high transition-colors"
              >
                <Icon name={expandedDb === db.name ? "expand_more" : "chevron_right"} size={16} className="text-on-surface-variant" />
                <Icon name="database" size={16} className="text-secondary" />
                <span className="font-headline text-sm text-on-surface">{db.name}</span>
                <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant ml-auto">
                  {db.schemas.length} schemas
                </span>
              </button>

              {expandedDb === db.name && db.schemas.map((schema) => (
                <div key={schema.name} className="ml-4">
                  <button
                    type="button"
                    onClick={() => setExpandedSchema(expandedSchema === `${db.name}.${schema.name}` ? null : `${db.name}.${schema.name}`)}
                    className="flex items-center gap-2 w-full px-2 py-1.5 hover:bg-surface-container-high transition-colors"
                  >
                    <Icon name={expandedSchema === `${db.name}.${schema.name}` ? "expand_more" : "chevron_right"} size={16} className="text-on-surface-variant" />
                    <Icon name="folder" size={16} className="text-secondary" />
                    <span className="text-sm text-on-surface">{schema.name}</span>
                    <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant ml-auto">
                      {schema.tables.length} tables
                    </span>
                  </button>

                  {expandedSchema === `${db.name}.${schema.name}` && schema.tables.map((table) => {
                    const isSelected = selectedTable?.db === db.name && selectedTable?.schema === schema.name && selectedTable?.table.name === table.name;
                    return (
                      <button
                        key={table.name}
                        type="button"
                        onClick={() => setSelectedTable({ db: db.name, schema: schema.name, table })}
                        className={`flex items-center gap-2 w-full ml-4 px-2 py-1.5 transition-colors ${
                          isSelected ? "bg-secondary-container text-on-secondary-container" : "hover:bg-surface-container-high"
                        }`}
                      >
                        <Icon name="table_chart" size={16} className={isSelected ? "text-secondary" : "text-on-surface-variant"} />
                        <span className="text-sm">{table.name}</span>
                        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant ml-auto">
                          {table.rowCount.toLocaleString()} rows · {table.columns.length} cols
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          ))}
        </div>

        {/* Selected table details */}
        {selectedTable && (
          <div className="border-t border-outline-variant px-4 py-3 bg-surface-container-low">
            <div className="flex items-center justify-between mb-2">
              <span className="font-headline text-sm text-on-surface">
                {selectedTable.db}.{selectedTable.schema}.{selectedTable.table.name}
              </span>
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                {selectedTable.table.columns.length} columns
              </span>
            </div>
            <div className="flex flex-wrap gap-1 mb-3">
              {selectedTable.table.columns.map((col) => (
                <span key={col.name} className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-xs font-mono ${col.isPii ? "bg-error-container text-on-error-container" : "bg-surface-container-high text-on-surface-variant"}`}>
                  {col.isPii && <Icon name="shield" size={10} />}
                  {col.name}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-4 py-3 border-t border-outline-variant">
          <button type="button" onClick={() => setTargetModalOpen(false)} className="px-4 py-2 border border-outline-variant font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-on-surface transition-colors">
            Cancel
          </button>
          <button
            type="button"
            onClick={handleAddTarget}
            disabled={!selectedTable}
            className="px-4 py-2 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
          >
            Add Target
          </button>
        </div>
      </div>
    </div>
  );
}
