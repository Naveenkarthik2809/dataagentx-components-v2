"use client";

import { Icon } from "@/components/ui/icon";
import type { Pipeline } from "@/lib/mock/generators/pipelines";

interface PipelineCardProps {
  pipeline: Pipeline;
  onOpen: () => void;
  onDelete: () => void;
}

const statusColorMap: Record<string, string> = {
  active: "bg-green-100 text-green-800 border border-green-300",
  paused: "bg-surface-container-high text-on-surface",
  failed: "bg-error text-on-primary",
  draft: "bg-amber-100 text-amber-800 border border-amber-300",
};

const statusIconMap: Record<string, string> = {
  active: "check_circle",
  paused: "pause_circle",
  failed: "error",
  draft: "edit_note",
};

const statusLabelMap: Record<string, string> = {
  active: "Published",
  paused: "Paused",
  failed: "Failed",
  draft: "Draft",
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
        <span className={`px-1.5 py-0.5 font-label text-[9px] font-bold uppercase tracking-wider shrink-0 ${statusColorMap[pipeline.status] ?? ""}`}>
          {statusLabelMap[pipeline.status] ?? pipeline.status}
        </span>
        <button type="button" onClick={onDelete} className="text-on-surface-variant hover:text-error p-0.5 shrink-0 transition-colors" aria-label="Delete pipeline">
          <Icon name="delete" size={14} />
        </button>
      </div>

      <p className="font-body text-xs text-on-surface-variant mb-3 flex-1 line-clamp-2">
        {pipeline.description}
      </p>

      <div className="flex items-center justify-between border-t border-outline-variant/15 pt-3 mt-auto">
        {pipeline.status === "active" ? (
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-green-700 truncate">
            Published
          </span>
        ) : pipeline.status === "draft" ? (
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant truncate">
            Not published
          </span>
        ) : (
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant truncate">
            {pipeline.successRate}% success · {pipeline.avgDuration}
          </span>
        )}
        <button
          type="button"
          onClick={onOpen}
          className="flex items-center gap-1 px-2.5 py-1 font-label text-[10px] uppercase tracking-widest text-primary border border-primary hover:bg-primary hover:text-on-primary transition-colors shrink-0"
        >
          <Icon name="open_in_new" size={12} />
          Open
        </button>
      </div>
    </article>
  );
}
