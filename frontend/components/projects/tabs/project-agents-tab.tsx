"use client";

import { Icon } from "@/components/ui/icon";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { useProjectsStore } from "@/stores/projects-store";
import { navigatorAgents } from "@/lib/mock/generators/project-navigator";

const statusMap: Record<string, StatusType> = {
  ACTIVE: "healthy",
  INACTIVE: "stopped",
  ERROR: "failed",
};

export function ProjectAgentsTab() {
  const openDrawer = useProjectsStore((s) => s.openDrawer);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {navigatorAgents.map((agent) => (
        <button
          key={agent.id}
          type="button"
          onClick={() =>
            openDrawer({
              type: "agent",
              id: agent.id,
              name: agent.name,
              data: { status: agent.status },
            })
          }
          className="bg-surface-container-lowest shadow-brutalist p-5 flex flex-col gap-3 text-left hover:ring-2 hover:ring-primary/30 transition-all"
        >
          <div className="flex items-center justify-between">
            <StatusBadge
              status={statusMap[agent.status] ?? "pending"}
              label={agent.status}
            />
          </div>
          <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">
            {agent.name}
          </span>
          <div className="flex items-center gap-1 mt-auto pt-2 border-t border-outline-variant/50 text-on-surface-variant">
            <Icon name="smart_toy" size={14} />
            <span className="font-label text-[length:var(--text-label-sm)]">Agent</span>
          </div>
        </button>
      ))}
      {navigatorAgents.length === 0 && (
        <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant text-center py-8 col-span-full">
          No agents in this project.
        </p>
      )}
    </div>
  );
}
