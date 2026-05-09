"use client";

import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { Icon } from "@/components/ui/icon";
import { useProjectsStore } from "@/stores/projects-store";
import { navigatorSemanticModels } from "@/lib/mock/generators/project-navigator";

const statusMap: Record<string, StatusType> = {
  ACTIVE: "healthy",
  DRAFT: "pending",
};

export function ProjectSemanticModelsTab() {
  const openDrawer = useProjectsStore((s) => s.openDrawer);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {navigatorSemanticModels.map((model) => (
        <button
          key={model.id}
          type="button"
          onClick={() =>
            openDrawer({
              type: "semantic-model",
              id: model.id,
              name: model.name,
              data: { version: model.version, status: model.status },
            })
          }
          className="bg-surface-container-lowest shadow-brutalist p-5 flex flex-col gap-3 text-left hover:ring-2 hover:ring-primary/30 transition-all"
        >
          <div className="flex items-center justify-between">
            <StatusBadge
              status={statusMap[model.status] ?? "pending"}
              label={model.status}
            />
            <span className="px-2 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
              {model.version}
            </span>
          </div>
          <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">
            {model.name}
          </span>
          <div className="flex items-center gap-1 mt-auto pt-2 border-t border-outline-variant/50 text-on-surface-variant">
            <Icon name="schema" size={14} />
            <span className="font-label text-[length:var(--text-label-sm)]">Semantic Model</span>
          </div>
        </button>
      ))}
      {navigatorSemanticModels.length === 0 && (
        <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant text-center py-8 col-span-full">
          No semantic models in this project.
        </p>
      )}
    </div>
  );
}
