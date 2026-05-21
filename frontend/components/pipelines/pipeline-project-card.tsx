"use client";

import { Icon } from "@/components/ui/icon";
import type { PipelineProject } from "@/stores/pipeline-projects-store";

interface PipelineProjectCardProps {
  project: PipelineProject;
  onOpen: () => void;
  onDelete: () => void;
}

const statusColorMap: Record<string, string> = {
  active: "bg-[#34c759]/10 text-[#34c759]",
  draft: "bg-primary/10 text-primary",
  archived: "bg-surface-container-low text-on-surface-variant",
};

const statusIconMap: Record<string, string> = {
  active: "check_circle",
  draft: "edit_note",
  archived: "archive",
};

const statusLabelMap: Record<string, string> = {
  active: "Active",
  draft: "Draft",
  archived: "Archived",
};

const envBadgeMap: Record<string, string> = {
  DEV: "bg-primary/10 text-primary",
  STAGING: "bg-primary/10 text-primary",
  PROD: "bg-[#34c759]/10 text-[#34c759]",
};

export function PipelineProjectCard({ project, onOpen, onDelete }: PipelineProjectCardProps) {
  return (
    <article className="bg-surface-container-lowest border border-transparent rounded-lg shadow-card hover:shadow-lg transition-all p-4 flex flex-col">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-9 h-9 bg-surface-container-low flex items-center justify-center shrink-0 border border-transparent">
          <Icon name={statusIconMap[project.status] ?? "folder"} size={20} className="text-primary" filled />
        </div>
        <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface tracking-tight truncate flex-1 min-w-0">
          {project.name}
        </h3>
        <span className={`text-xs font-medium rounded-full px-3 py-1 shrink-0 ${statusColorMap[project.status] ?? ""}`}>
          {statusLabelMap[project.status] ?? project.status}
        </span>
        <button type="button" onClick={onOpen} className="text-on-surface-variant hover:text-primary p-0.5 shrink-0 transition-colors" aria-label="Open project">
          <Icon name="open_in_new" size={14} />
        </button>
      </div>

      {project.description && (
        <p className="font-body text-xs text-on-surface-variant mb-3 flex-1 line-clamp-2">
          {project.description}
        </p>
      )}

      <div className="flex items-center gap-2 mt-auto pt-2 border-t border-outline-variant/20">
        <span className={`text-xs font-medium rounded-full px-3 py-1 ${envBadgeMap[project.environment] ?? "bg-surface-container-low text-on-surface-variant"}`}>
          {project.environment}
        </span>
        {project.tags.length > 0 && (
          <div className="flex items-center gap-1 flex-1 min-w-0 overflow-hidden">
            {project.tags.slice(0, 2).map((tag) => (
              <span key={tag} className="text-xs font-medium rounded-full px-3 py-1 bg-surface-container-low text-on-surface-variant truncate">
                {tag}
              </span>
            ))}
            {project.tags.length > 2 && (
              <span className="text-xs font-medium text-on-surface-variant">+{project.tags.length - 2}</span>
            )}
          </div>
        )}
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onDelete(); }}
          className="p-1 text-on-surface-variant hover:text-error hover:bg-error/10 transition-colors ml-auto shrink-0"
          aria-label={`Delete ${project.name}`}
        >
          <Icon name="delete" size={14} />
        </button>
      </div>
    </article>
  );
}
