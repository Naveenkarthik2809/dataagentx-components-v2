"use client";

import { Icon } from "@/components/ui/icon";
import type { SchemaTable } from "@/lib/semantic-architect/types";

export interface TableCardProps {
  table: SchemaTable;
  onToggle: () => void;
}

export function TableCard({ table, onToggle }: TableCardProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={`flex w-full items-start gap-2 bg-surface-container-lowest p-3 text-left rounded-lg shadow-card transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
        table.selected
          ? "border border-primary/50"
          : "border border-transparent"
      }`}
    >
      <span
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center border ${
          table.selected
            ? "border-primary bg-primary text-on-primary"
            : "border-outline-variant bg-surface"
        }`}
        aria-hidden="true"
      >
        {table.selected && <Icon name="check" size={16} />}
      </span>

      <div className="min-w-0 flex-1">
        <p className="font-label text-on-surface">{table.name}</p>
        <div className="mt-1 flex gap-4 text-[length:var(--text-body-sm)] text-on-surface-variant">
          <span>{table.columnCount} columns</span>
          <span>{table.rowCount} rows</span>
        </div>
      </div>
    </button>
  );
}
