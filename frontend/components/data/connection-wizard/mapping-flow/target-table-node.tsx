"use client";

import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Icon } from "@/components/ui/icon";
import type { TargetColumn } from "@/lib/mock/generators/connection-wizard";

// ── Types ───────────────────────────────────────────────────────────────────

export interface TargetTableNodeData {
  tableId: string;
  tableName: string;
  columns: TargetColumn[];
  [key: string]: unknown;
}

// ── TargetTableNode ─────────────────────────────────────────────────────────

function TargetTableNodeComponent({ data }: NodeProps) {
  const { tableName, columns } = data as unknown as TargetTableNodeData;

  return (
    <div className="border-2 border-tertiary/40 bg-tertiary/5 min-w-[240px]">
      {/* Table Header */}
      <div className="flex items-center gap-2 px-3 py-2 border-b-2 border-tertiary/30 bg-tertiary/10">
        <Icon name="table_chart" size={16} className="text-tertiary" />
        <span className="font-label text-[length:var(--text-label-lg)] font-medium text-on-surface truncate">
          {tableName}
        </span>
        <span className="ml-auto px-1.5 py-0.5 text-[9px] font-label font-medium bg-tertiary/20 text-tertiary border border-tertiary/30">TARGET</span>
      </div>

      {/* Column Rows */}
      <div className="py-1">
        {columns.map((col) => (
          <div
            key={col.id}
            className="relative flex items-center gap-2 px-3 py-1.5 hover:bg-surface-container-high transition-colors"
          >
            {/* Input Handle on the left */}
            <Handle
              id={col.id}
              type="target"
              position={Position.Left}
              style={{
                width: 10,
                height: 10,
                background: "var(--color-surface-container-highest)",
                border: "2px solid var(--color-outline-variant)",
                borderRadius: "50%",
                left: -5,
              }}
            />

            {/* Column info */}
            <div className="flex items-center gap-1.5 flex-1 min-w-0">
              <span className="font-body text-[length:var(--text-body-sm)] text-on-surface truncate">
                {col.name}
              </span>
              <span className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant/60 ml-auto shrink-0">
                {col.dataType}
              </span>
              {col.nullable && (
                <span className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant/40 shrink-0">
                  ?
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export const TargetTableNode = memo(TargetTableNodeComponent);
