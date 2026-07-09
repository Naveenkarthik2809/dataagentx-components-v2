"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import type { PipelineProject } from "@/stores/pipeline-projects-store";

interface PipelineProjectCardProps {
  project: PipelineProject;
  onOpen: () => void;
  onDelete: () => void;
}

const statusBadgeConfig: Record<string, string> = {
  active: "bg-tertiary-container text-on-tertiary-container",
  draft: "bg-accent-muted text-accent",
  archived: "bg-surface-container-high text-on-surface-variant",
};

const statusLabelMap: Record<string, string> = {
  active: "Active",
  draft: "Draft",
  archived: "Archived",
};

const envBadgeConfig: Record<string, string> = {
  DEV: "bg-secondary-container text-on-secondary-container",
  STAGING: "bg-tertiary-container text-on-tertiary-container",
  PROD: "bg-error-container text-on-error-container",
};

const tagBadgeStyle = "bg-surface-container text-on-surface-variant";

export function PipelineProjectCard({ project, onOpen, onDelete }: PipelineProjectCardProps) {
  const [hovered, setHovered] = useState(false);
  const statusBadge = statusBadgeConfig[project.status] ?? "bg-surface-container-high text-on-surface-variant";
  const statusLabel = statusLabelMap[project.status] ?? project.status;
  const envBadge = envBadgeConfig[project.environment] ?? "bg-surface-container-low text-on-surface-variant";
  const updatedAt = new Date(project.updated_at).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });

  return (
    <article
      onClick={onOpen}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="group relative bg-surface-container-lowest border border-outline-variant rounded-xl px-4 py-3.5 flex flex-col cursor-pointer transition-all duration-150 hover:border-outline-variant hover:shadow-[var(--shadow-card-hover)]"
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(); } }}
      aria-label={`Open ${project.name}`}
    >
      {/* Title + Status badge */}
      <div className="flex items-center justify-between gap-2 mb-1">
        <h3 className="font-headline text-sm font-semibold text-on-surface leading-tight truncate flex-1 min-w-0">
          {project.name}
        </h3>
        <div className="flex items-center gap-1.5 shrink-0">
          {project.execution_status?.status === "running" && (
            <span className="flex items-center gap-1 text-[10px] font-semibold rounded-md px-1.5 py-0.5 bg-primary/10 text-primary border border-primary/20">
              <span className="relative flex h-1.5 w-1.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-primary" />
              </span>
              Running
            </span>
          )}
          {project.execution_status?.status === "paused" && (
            <span className="flex items-center gap-1 text-[10px] font-semibold rounded-md px-1.5 py-0.5 bg-amber-500/10 text-amber-600 border border-amber-500/20">
              <Icon name="pause" size={10} />
              Paused
            </span>
          )}
          {project.execution_status?.status === "failed" && (
            <span className="text-[10px] font-semibold rounded-md px-1.5 py-0.5 bg-error/10 text-error border border-error/20">
              Failed
            </span>
          )}
          {project.execution_status?.status === "cancelled" && (
            <span className="text-[10px] font-semibold rounded-md px-1.5 py-0.5 bg-amber-500/10 text-amber-600 border border-amber-500/20">
              Cancelled
            </span>
          )}
          {project.execution_status?.status === "completed" && (
            <span className="text-[10px] font-semibold rounded-md px-1.5 py-0.5 bg-tertiary/10 text-tertiary border border-tertiary/20">
              Completed
            </span>
          )}
          <span className={`text-[10px] font-semibold rounded-md px-1.5 py-0.5 ${statusBadge}`}>
            {statusLabel}
          </span>
        </div>
      </div>

      {/* Description */}
      {project.description && (
        <p className="text-xs text-on-surface-variant line-clamp-1 leading-normal mb-2">
          {project.description}
        </p>
      )}

      {/* Footer: env + tags + updated + delete */}
      <div className="flex items-center gap-1.5 mt-auto pt-2 border-t border-outline-variant">
        {/* Environment badge — only show if environment is set */}
        {project.environment && (
          <span className={`text-[10px] font-semibold tracking-wide uppercase rounded-md px-1.5 py-0.5 ${envBadge}`}>
            {project.environment}
          </span>
        )}

        {/* Tags */}
        {project.tags.length > 0 && (
          <span className={`text-[10px] font-medium rounded-md px-1.5 py-0.5 capitalize ${tagBadgeStyle}`}>
            {project.tags[0]}
          </span>
        )}

        {/* Updated date */}
        <span className="text-[10px] text-on-surface-variant/60 ml-auto">
          {updatedAt}
        </span>

        {/* Delete — hover only, dedicated error color */}
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onDelete(); }}
          className={`p-0.5 rounded-md text-error/70 hover:text-error hover:bg-error-container transition-all ${hovered ? "opacity-100" : "opacity-0"}`}
          aria-label={`Delete ${project.name}`}
        >
          <Icon name="delete" size={13} />
        </button>
      </div>
    </article>
  );
}
