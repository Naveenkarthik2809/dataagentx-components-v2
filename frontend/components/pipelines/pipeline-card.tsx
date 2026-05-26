"use client";

import { Icon } from "@/components/ui/icon";
import type { Pipeline } from "@/lib/mock/generators/pipelines";

interface PipelineCardProps {
  pipeline: Pipeline;
  onOpen: () => void;
  onDelete: () => void;
}

const statusColorMap: Record<string, string> = {
  active: "bg-surface-container-high text-on-surface",
  paused: "bg-surface-container-low text-on-surface-variant",
  failed: "bg-error-container text-error",
  draft: "bg-surface-container-low text-on-surface-variant",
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
    <article className="bg-surface-container-lowest border border-outline/60 rounded-lg p-4 flex flex-col cursor-pointer transition-all duration-150 hover:border-on-surface-variant/30 hover:shadow-[var(--shadow-card-hover)]">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-8 h-8 bg-surface-container-low flex items-center justify-center shrink-0 rounded">
          <Icon name={statusIconMap[pipeline.status] ?? "hub"} size={16} className="text-on-surface-variant" filled />
        </div>
        <h3 className="font-headline text-[length:var(--text-body-md)] font-semibold text-on-surface tracking-tight truncate flex-1 min-w-0">
          {pipeline.name}
        </h3>
        <span className={`text-[10px] font-medium rounded px-1.5 py-0.5 shrink-0 ${statusColorMap[pipeline.status] ?? ""}`}>
          {statusLabelMap[pipeline.status] ?? pipeline.status}
        </span>
        <button type="button" onClick={onOpen} className="text-on-surface-variant/60 hover:text-on-surface p-0.5 shrink-0 transition-colors" aria-label="Open pipeline">
          <Icon name="open_in_new" size={14} />
        </button>
      </div>

      <p className="font-body text-[length:var(--text-label-sm)] text-on-surface-variant mb-3 flex-1 line-clamp-2 leading-relaxed">
        {pipeline.description}
      </p>
    </article>
  );
}
