"use client";

import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import type { Project } from "@/lib/mock/generators";

const statusMap: Record<Project["status"], StatusType> = {
  Active: "healthy",
  Draft: "pending",
  Archived: "stopped",
};

interface ProjectCardProps {
  project: Project;
}

export function ProjectCard({ project }: ProjectCardProps) {
  const router = useRouter();

  const totalResources =
    project.resources.pipelines +
    project.resources.agents +
    project.resources.semanticModels;

  return (
    <div className="bg-surface-container-lowest border border-outline-variant shadow-sm p-3 flex flex-col gap-3">
      {/* Top row: status + environment + view button */}
      <div className="flex items-center justify-between">
        <StatusBadge status={statusMap[project.status]} label={project.status} />
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
            {project.environment}
          </span>
          <button type="button" onClick={() => router.push(`/projects/${project.id}`)} className="text-on-surface-variant hover:text-primary p-0.5 shrink-0 transition-colors" aria-label="View">
            <Icon name="open_in_new" size={14} />
          </button>
        </div>
      </div>

      {/* Name */}
      <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">
        {project.name}
      </span>

      {/* Description (truncated 1 line) */}
      <p className="font-body text-[11px] text-on-surface-variant truncate">
        {project.description}
      </p>

      {/* Owner */}
      <div className="flex items-center gap-1 text-on-surface-variant">
        <Icon name="person" size={14} />
        <span className="font-label text-[length:var(--text-label-sm)]">{project.owner}</span>
      </div>

      {/* Resource counts */}
      <div className="flex items-center gap-4 text-on-surface-variant">
        <div className="flex items-center gap-1">
          <Icon name="hub" size={14} />
          <span className="font-label text-[length:var(--text-label-sm)]">{project.resources.pipelines}</span>
        </div>
        <div className="flex items-center gap-1">
          <Icon name="smart_toy" size={14} />
          <span className="font-label text-[length:var(--text-label-sm)]">{project.resources.agents}</span>
        </div>
        <div className="flex items-center gap-1">
          <Icon name="account_tree" size={14} />
          <span className="font-label text-[length:var(--text-label-sm)]">{project.resources.semanticModels}</span>
        </div>
      </div>

      {/* Footer: last updated */}
      <div className="flex items-center justify-between mt-auto pt-2 border-t border-outline-variant/50">
        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          Updated {formatRelativeTime(project.lastUpdated)}
        </span>
      </div>
    </div>
  );
}

function formatRelativeTime(isoString: string): string {
  const now = new Date();
  const date = new Date(isoString);
  const diffMs = now.getTime() - date.getTime();
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffHours < 1) return "just now";
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}w ago`;
  return `${Math.floor(diffDays / 30)}mo ago`;
}
