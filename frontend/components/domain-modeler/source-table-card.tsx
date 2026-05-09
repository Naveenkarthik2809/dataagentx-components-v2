"use client";

import { Icon } from "@/components/ui/icon";
import type { SourceTable } from "@/lib/mock/generators";

interface SourceTableCardProps {
  table: SourceTable;
  onDelete: () => void;
}

export function SourceTableCard({ table, onDelete }: SourceTableCardProps) {
  return (
    <div className="border-l-4 border-primary bg-surface-container-lowest p-4 flex items-center justify-between">
      <div className="flex items-center gap-3">
        <Icon name="table_chart" className="text-primary" size={20} />
        <div>
          <span className="font-headline text-[length:var(--text-body-md)] text-on-surface truncate block">
            {table.name}
          </span>
          <div className="flex items-center gap-2 mt-0.5">
            <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
              {table.databaseType}
            </span>
            <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
              • {table.columnCount} COLUMNS
            </span>
          </div>
        </div>
      </div>
      <button
        type="button"
        onClick={onDelete}
        className="text-on-surface-variant hover:text-error p-1"
        aria-label={`Delete ${table.name}`}
      >
        <Icon name="delete_outline" size={20} />
      </button>
    </div>
  );
}
