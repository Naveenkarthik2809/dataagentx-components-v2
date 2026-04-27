"use client";

import { Icon } from "@/components/ui/icon";
import { StatusBadge } from "@/components/ui/status-badge";
import { useProjectsStore } from "@/stores/projects-store";
import { navigatorDataSources } from "@/lib/mock/generators/project-navigator";

export function ProjectDataSourcesTab() {
  const openDrawer = useProjectsStore((s) => s.openDrawer);

  return (
    <div className="flex flex-col gap-3">
      {navigatorDataSources.map((source) => (
        <button
          key={source.id}
          type="button"
          onClick={() =>
            openDrawer({
              type: "data-source",
              id: source.id,
              name: source.name,
              data: { type: source.type, connectionStatus: "Connected" },
            })
          }
          className="bg-surface-container-lowest shadow-brutalist p-5 flex items-center gap-4 text-left w-full hover:ring-2 hover:ring-primary/30 transition-all"
        >
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 mb-1">
              <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">
                {source.name}
              </span>
              <span className="px-2 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                {source.type}
              </span>
            </div>
            <div className="flex items-center gap-2 text-on-surface-variant">
              <Icon name="database" size={14} />
              <span className="font-label text-[length:var(--text-label-sm)]">
                Data Source
              </span>
            </div>
          </div>
          <StatusBadge status="healthy" label="Connected" />
        </button>
      ))}
      {navigatorDataSources.length === 0 && (
        <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant text-center py-8">
          No data sources in this project.
        </p>
      )}
    </div>
  );
}
