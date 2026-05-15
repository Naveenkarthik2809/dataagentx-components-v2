"use client";

import { Icon } from "@/components/ui/icon";
import type { PipelineProject } from "@/stores/pipeline-projects-store";

interface PipelineProjectCardProps {
  project: PipelineProject;
  onOpen: () => void;
  onDelete: () => void;
}

const statusColorMap: Record<string, string> = {
  active: "bg-green-100 text-green-800 border border-green-300",
  draft: "bg-amber-100 text-amber-800 border border-amber-300",
  archived: "bg-surface-container-high text-on-surface",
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
  DEV: "bg-blue-100 text-blue-800 border border-blue-300",
  STAGING: "bg-purple-100 text-purple-800 border border-purple-300",
  PROD: "bg-green-100 text-green-800 border border-green-300",
};

export function PipelineProjectCard({ project, onOpen, onDelete }: PipelineProjectCardProps) {
  return (
    <article className="bg-surface-container-lowest border border-outline-variant shadow-sm p-4 flex flex-col">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-9 h-9 bg-surface-container-low flex items-center justify-center shrink-0 border border-outline-variant/15">
          <Icon name={statusIconMap[project.status] ?? "folder"} size={20} className="text-primary" filled />
        </div>
        <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface tracking-tight truncate flex-1 min-w-0">
          {project.name}
        </h3>
        <span className={`px-1.5 py-0.5 font-label text-[9px] font-bold uppercase tracking-wider shrink-0 ${statusColorMap[project.status] ?? ""}`}>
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
        <span className={`px-1.5 py-0.5 font-label text-[9px] font-bold uppercase tracking-wider ${envBadgeMap[project.environment] ?? "bg-surface-container-high text-on-surface"}`}>
          {project.environment}
        </span>
        {project.tags.length > 0 && (
          <div className="flex items-center gap-1 flex-1 min-w-0 overflow-hidden">
            {project.tags.slice(0, 2).map((tag) => (
              <span key={tag} className="px-1.5 py-0.5 font-label text-[9px] uppercase tracking-wider bg-surface-container-high text-on-surface-variant truncate">
                {tag}
              </span>
            ))}
            {project.tags.length > 2 && (
              <span className="font-label text-[9px] text-on-surface-variant">+{project.tags.length - 2}</span>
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
