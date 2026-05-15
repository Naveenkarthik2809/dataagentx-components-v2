"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import type {
  SourceSchema,
  SourceTable,
  SourceColumn,
} from "@/lib/mock/generators/connection-wizard";

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface SchemaTreeProps {
  schemas: SourceSchema[];
  selectedTables: string[];
  onTableSelect: (tableId: string) => void;
  onTableDeselect: (tableId: string) => void;
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function formatRecordCount(count: number | null | undefined): string {
  if (count == null) return "—";
  return count.toLocaleString();
}

// ── Column Row ──────────────────────────────────────────────────────────────

function ColumnRow({ column }: { column: SourceColumn }) {
  return (
    <div className="flex items-center gap-2 py-1.5 px-3 ml-12 text-[length:var(--text-body-sm)] font-body">
      <span className="text-on-surface font-medium min-w-[120px] truncate">
        {column.name}
      </span>
      <span className="text-on-surface-variant font-mono text-[length:var(--text-body-xs)]">
        {column.dataType}
      </span>
      {column.nullable && (
        <span className="px-1.5 py-0.5 text-[10px] font-label font-medium bg-surface-container-high text-on-surface-variant border border-outline-variant/30">
          NULL
        </span>
      )}
      {column.isPrimaryKey && (
        <span className="px-1.5 py-0.5 text-[10px] font-label font-medium bg-primary/10 text-primary border border-primary/30">
          PK
        </span>
      )}
    </div>
  );
}

// ── Table Node ──────────────────────────────────────────────────────────────

function TableNode({
  table,
  isSelected,
  isExpanded,
  onToggleExpand,
  onToggleSelect,
}: {
  table: SourceTable;
  isSelected: boolean;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onToggleSelect: () => void;
}) {
  return (
    <div>
      <div className="flex items-center gap-2 py-2 px-2 ml-6 hover:bg-surface-container-high transition-colors">
        {/* Expand/collapse button */}
        <button
          type="button"
          onClick={onToggleExpand}
          className="w-5 h-5 flex items-center justify-center shrink-0 text-on-surface-variant hover:text-on-surface"
          aria-label={isExpanded ? `Collapse ${table.name}` : `Expand ${table.name}`}
        >
          <Icon
            name={isExpanded ? "expand_more" : "chevron_right"}
            size={18}
          />
        </button>

        {/* Checkbox for table selection */}
        <input
          type="checkbox"
          checked={isSelected}
          onChange={onToggleSelect}
          className="w-4 h-4 shrink-0 accent-primary cursor-pointer"
          aria-label={`Select table ${table.name}`}
        />

        {/* Table icon */}
        <Icon name="table_chart" size={16} className="text-on-surface-variant shrink-0" />

        {/* Table name */}
        <span className="font-label text-[length:var(--text-label-md)] font-medium text-on-surface truncate">
          {table.name}
        </span>

        {/* Record count */}
        <span className="ml-auto font-body text-[length:var(--text-body-xs)] text-on-surface-variant shrink-0">
          {formatRecordCount(table.recordCount)} records
        </span>
      </div>

      {/* Columns */}
      {isExpanded && (
        <div className="border-l-2 border-outline-variant/20 ml-9">
          {table.columns.map((column) => (
            <ColumnRow key={column.id} column={column} />
          ))}
        </div>
      )}
    </div>
  );
}

// ── Schema Node ─────────────────────────────────────────────────────────────

function SchemaNode({
  schema,
  selectedTables,
  expandedNodes,
  onToggleExpand,
  onTableSelect,
  onTableDeselect,
}: {
  schema: SourceSchema;
  selectedTables: string[];
  expandedNodes: Set<string>;
  onToggleExpand: (nodeId: string) => void;
  onTableSelect: (tableId: string) => void;
  onTableDeselect: (tableId: string) => void;
}) {
  const schemaNodeId = `schema-${schema.id}`;
  const isExpanded = expandedNodes.has(schemaNodeId);

  return (
    <div className="mb-1">
      {/* Schema header */}
      <button
        type="button"
        onClick={() => onToggleExpand(schemaNodeId)}
        className="flex items-center gap-2 w-full py-2.5 px-2 hover:bg-surface-container-high transition-colors text-left"
        aria-expanded={isExpanded}
        aria-label={`${isExpanded ? "Collapse" : "Expand"} schema ${schema.name}`}
      >
        <span className="w-5 h-5 flex items-center justify-center shrink-0 text-on-surface-variant">
          <Icon
            name={isExpanded ? "expand_more" : "chevron_right"}
            size={20}
          />
        </span>
        <Icon name="schema" size={18} className="text-primary shrink-0" />
        <span className="font-label text-[length:var(--text-label-lg)] font-bold text-on-surface">
          {schema.name}
        </span>
        <span className="ml-auto font-body text-[length:var(--text-body-xs)] text-on-surface-variant">
          {schema.tables.length} {schema.tables.length === 1 ? "table" : "tables"}
        </span>
      </button>

      {/* Tables */}
      {isExpanded && (
        <div>
          {schema.tables.map((table) => {
            const tableNodeId = `table-${table.id}`;
            const isTableExpanded = expandedNodes.has(tableNodeId);
            const isTableSelected = selectedTables.includes(table.id);

            return (
              <TableNode
                key={table.id}
                table={table}
                isSelected={isTableSelected}
                isExpanded={isTableExpanded}
                onToggleExpand={() => onToggleExpand(tableNodeId)}
                onToggleSelect={() => {
                  if (isTableSelected) {
                    onTableDeselect(table.id);
                  } else {
                    onTableSelect(table.id);
                  }
                }}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── SchemaTree ──────────────────────────────────────────────────────────────

export function SchemaTree({
  schemas,
  selectedTables,
  onTableSelect,
  onTableDeselect,
}: SchemaTreeProps) {
  const [expandedNodes, setExpandedNodes] = useState<Set<string>>(() => {
    // Expand all schema nodes by default
    return new Set(schemas.map((s) => `schema-${s.id}`));
  });

  const toggleExpand = (nodeId: string) => {
    setExpandedNodes((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) {
        next.delete(nodeId);
      } else {
        next.add(nodeId);
      }
      return next;
    });
  };

  if (schemas.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <Icon name="search_off" size={32} className="text-on-surface-variant mb-3" />
        <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant">
          No schemas found.
        </p>
        <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mt-1">
          Ensure the connection is configured correctly.
        </p>
      </div>
    );
  }

  return (
    <div className="border border-outline-variant/30 bg-surface-container divide-y divide-outline-variant/20">
      {schemas.map((schema) => (
        <SchemaNode
          key={schema.id}
          schema={schema}
          selectedTables={selectedTables}
          expandedNodes={expandedNodes}
          onToggleExpand={toggleExpand}
          onTableSelect={onTableSelect}
          onTableDeselect={onTableDeselect}
        />
      ))}
    </div>
  );
}
