"use client";

import { useEffect } from "react";
import { Icon } from "@/components/ui/icon";
import { useProjectsStore } from "@/stores/projects-store";

const TYPE_LABELS: Record<string, string> = {
  agent: "Agent",
  "semantic-model": "Semantic Model",
  "data-source": "Data Source",
};

const TYPE_ICONS: Record<string, string> = {
  agent: "smart_toy",
  "semantic-model": "schema",
  "data-source": "database",
};

export function ResourceDrawer() {
  const drawerItem = useProjectsStore((s) => s.drawerItem);
  const closeDrawer = useProjectsStore((s) => s.closeDrawer);

  useEffect(() => {
    if (!drawerItem) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeDrawer();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [drawerItem, closeDrawer]);

  if (!drawerItem) return null;

  const { type, name, data } = drawerItem;

  return (
    <aside
      className="fixed top-[var(--topbar-height)] right-0 bottom-0 w-[var(--copilot-width)] z-20 flex flex-col bg-surface-container shadow-brutalist-left border-l border-outline-variant"
      role="complementary"
      aria-label={`${name} details`}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-outline-variant shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Icon
            name={TYPE_ICONS[type] ?? "info"}
            className="text-primary shrink-0"
            size={20}
          />
          <span className="font-headline font-bold text-on-surface text-sm truncate">
            {name}
          </span>
        </div>
        <button
          onClick={closeDrawer}
          className="p-1 hover:bg-surface-dim transition-colors shrink-0"
          aria-label="Close drawer"
        >
          <Icon name="close" size={18} />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {/* Type badge */}
        <div>
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
            Type
          </span>
          <p className="mt-1 text-sm text-on-surface">
            {TYPE_LABELS[type] ?? type}
          </p>
        </div>

        {/* Data properties */}
        {Object.entries(data).map(([key, value]) => (
          <div key={key}>
            <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
              {key.replace(/([A-Z])/g, " $1").replace(/^./, (s) => s.toUpperCase())}
            </span>
            <p className="mt-1 text-sm text-on-surface break-words">
              {String(value ?? "—")}
            </p>
          </div>
        ))}
      </div>
    </aside>
  );
}
