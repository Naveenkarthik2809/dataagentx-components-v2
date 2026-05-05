"use client";

import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Icon } from "@/components/ui/icon";
import type { SourceColumn } from "@/lib/mock/generators/connection-wizard";

// ── Types ───────────────────────────────────────────────────────────────────

export interface SourceTableNodeData {
  tableId: string;
  tableName: string;
  columns: SourceColumn[];
  mappedColumnIds: string[];
  [key: string]: unknown;
}

// ── SourceTableNode ─────────────────────────────────────────────────────────

function SourceTableNodeComponent({ data }: NodeProps) {
  const { tableName, columns, mappedColumnIds } =
    data as unknown as SourceTableNodeData;

  return (
    <div className="border-2 border-primary/40 bg-primary/5 min-w-[240px]">
      {/* Table Header */}
      <div className="flex items-center gap-2 px-3 py-2 border-b-2 border-primary/30 bg-primary/10">
        <Icon name="table_chart" size={16} className="text-primary" />
        <span className="font-label text-[length:var(--text-label-lg)] font-medium text-on-surface truncate">
          {tableName}
        </span>
        <span className="ml-auto px-1.5 py-0.5 text-[9px] font-label font-medium bg-primary/20 text-primary border border-primary/30">SOURCE</span>
      </div>

      {/* Column Rows */}
      <div className="py-1">
        {columns.map((col) => {
          const isMapped = mappedColumnIds.includes(col.id);
          const showWarning = col.isPrimaryKey && !isMapped;

          return (
            <div
              key={col.id}
              className="relative flex items-center gap-2 px-3 py-1.5 hover:bg-surface-container-high transition-colors"
            >
              {/* Column info */}
              <div className="flex items-center gap-1.5 flex-1 min-w-0">
                {col.isPrimaryKey && (
                  <Icon
                    name="key"
                    size={14}
                    className="text-tertiary shrink-0"
                  />
                )}
                <span className="font-body text-[length:var(--text-body-sm)] text-on-surface truncate">
                  {col.name}
                </span>
                <span className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant/60 ml-auto shrink-0">
                  {col.dataType}
                </span>
              </div>

              {/* Warning icon for unmapped primary keys */}
              {showWarning && (
                <Icon
                  name="warning"
                  size={14}
                  className="text-error shrink-0"
                />
              )}

              {/* Output Handle on the right */}
              <Handle
                id={col.id}
                type="source"
                position={Position.Right}
                style={{
                  width: 10,
                  height: 10,
                  background: isMapped
                    ? "var(--color-primary)"
                    : "var(--color-surface-container-highest)",
                  border: "2px solid var(--color-outline-variant)",
                  borderRadius: "50%",
                  right: -5,
                }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

export const SourceTableNode = memo(SourceTableNodeComponent);
