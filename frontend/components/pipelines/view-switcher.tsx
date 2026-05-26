"use client";

import { Icon } from "@/components/ui/icon";

export type ViewMode = "grid" | "table";

interface ViewSwitcherProps {
  view: ViewMode;
  onChange: (view: ViewMode) => void;
}

export function ViewSwitcher({ view, onChange }: ViewSwitcherProps) {
  return (
    <div className="flex items-center gap-0.5 p-0.5 bg-surface-container-low rounded-lg" role="radiogroup" aria-label="View mode">
      <button
        type="button"
        role="radio"
        aria-checked={view === "grid"}
        onClick={() => onChange("grid")}
        className={`p-1.5 rounded-md transition-all duration-150 ${
          view === "grid"
            ? "bg-surface-container-lowest text-on-surface shadow-sm"
            : "text-on-surface-variant hover:text-on-surface"
        }`}
        aria-label="Grid view"
      >
        <Icon name="grid_view" size={16} />
      </button>
      <button
        type="button"
        role="radio"
        aria-checked={view === "table"}
        onClick={() => onChange("table")}
        className={`p-1.5 rounded-md transition-all duration-150 ${
          view === "table"
            ? "bg-surface-container-lowest text-on-surface shadow-sm"
            : "text-on-surface-variant hover:text-on-surface"
        }`}
        aria-label="Table view"
      >
        <Icon name="table_rows" size={16} />
      </button>
    </div>
  );
}
