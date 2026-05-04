"use client";

import { Icon } from "@/components/ui/icon";
import type { Pipeline } from "@/lib/mock/generators/pipelines";

interface PipelineCardProps {
  pipeline: Pipeline;
  onOpen: () => void;
  onDelete: () => void;
}

const statusColorMap: Record<string, string> = {
  active: "bg-tertiary text-on-primary",
  paused: "bg-surface-container-high text-on-surface",
  failed: "bg-error text-on-primary",
  draft: "bg-surface-container-high text-on-surface",
};

const statusIconMap: Record<string, string> = {
  active: "play_circle",
  paused: "pause_circle",
  failed: "error",
  draft: "edit_note",
};

export function PipelineCard({ pipeline, onOpen, onDelete }: PipelineCardProps) {
  return (
    <article className="bg-surface-container-lowest border border-outline-variant shadow-sm p-4 flex flex-col">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-9 h-9 bg-surface-container-low flex items-center justify-center shrink-0 border border-outline-variant/15">
          <Icon name={statusIconMap[pipeline.status] ?? "hub"} size={20} className="text-primary" filled />
        </div>
        <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface tracking-tight truncate flex-1 min-w-0">
          {pipeline.name}
        </h3>
        <span
          className={`px-2 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider shrink-0 truncate ${statusColorMap[pipeline.status] ?? ""}`}
        >
          {pipeline.status}
        </span>
        <button type="button" onClick={onOpen} className="text-on-surface-variant hover:text-primary p-0.5 shrink-0 transition-colors" aria-label="View">
          <Icon name="open_in_new" size={14} />
        </button>
      </div>

      <p className="font-body text-xs text-on-surface-variant mb-3 flex-1 line-clamp-2">
        {pipeline.description}
      </p>

      <div className="flex items-center justify-between border-t border-outline-variant/15 pt-3 mt-auto">
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant truncate">
          {pipeline.successRate}% success · {pipeline.avgDuration}
        </span>
      </div>
    </article>
  );
}
