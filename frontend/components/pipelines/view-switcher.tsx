"use client";

import { Icon } from "@/components/ui/icon";

export type ViewMode = "grid" | "table";

interface ViewSwitcherProps {
  view: ViewMode;
  onChange: (view: ViewMode) => void;
}

export function ViewSwitcher({ view, onChange }: ViewSwitcherProps) {
  return (
    <div className="flex border border-outline-variant">
      <button
        type="button"
        onClick={() => onChange("grid")}
        className={`px-3 py-2 flex items-center gap-1.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
          view === "grid"
            ? "bg-primary text-on-primary"
            : "text-on-surface-variant hover:bg-surface-container-low"
        }`}
        aria-label="Grid view"
      >
        <Icon name="grid_view" size={16} />
        Grid
      </button>
      <button
        type="button"
        onClick={() => onChange("table")}
        className={`px-3 py-2 flex items-center gap-1.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
          view === "table"
            ? "bg-primary text-on-primary"
            : "text-on-surface-variant hover:bg-surface-container-low"
        }`}
        aria-label="Table view"
      >
        <Icon name="table_rows" size={16} />
        Table
      </button>
    </div>
  );
}
