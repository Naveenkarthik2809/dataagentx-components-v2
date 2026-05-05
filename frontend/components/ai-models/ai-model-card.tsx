"use client";

import { Icon } from "@/components/ui/icon";
import type { AiModel } from "@/lib/mock/generators/ai-models";

interface AiModelCardProps {
  model: AiModel;
  onOpen: () => void;
  onDelete: () => void;
}

const statusColorMap: Record<string, string> = {
  available: "bg-surface-container-high text-on-surface",
  deployed: "bg-tertiary text-on-primary",
  deprecated: "bg-error text-on-primary",
};

const typeIconMap: Record<string, string> = {
  llm: "psychology",
  embedding: "data_array",
  vision: "visibility",
  audio: "graphic_eq",
  multimodal: "hub",
};

export function AiModelCard({ model, onOpen, onDelete }: AiModelCardProps) {
  return (
    <article className="bg-surface-container-lowest border border-outline-variant shadow-sm p-4 flex flex-col">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-9 h-9 bg-surface-container-low flex items-center justify-center shrink-0 border border-outline-variant/15">
          <Icon name={typeIconMap[model.type] ?? "model_training"} size={20} className="text-primary" filled />
        </div>
        <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface tracking-tight truncate flex-1 min-w-0">
          {model.name}
        </h3>
        <span className={`px-2 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider shrink-0 ${statusColorMap[model.status] ?? ""}`}>
          {model.status}
        </span>
        <button type="button" onClick={onOpen} className="text-on-surface-variant hover:text-primary p-0.5 shrink-0 transition-colors" aria-label="View">
          <Icon name="open_in_new" size={14} />
        </button>
      </div>

      <div className="flex items-center gap-2 mb-4">
        <span className="px-2 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant truncate">
          {model.provider}
        </span>
        <span className="px-2 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant truncate">
          {model.type}
        </span>
      </div>

      <div className="flex flex-col gap-1 mb-3 flex-1">
        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          Context: {model.contextWindow.toLocaleString()} tokens
        </span>
      </div>

      <div className="flex items-center justify-between border-t border-outline-variant/15 pt-3 mt-auto">
        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          Latency: {model.latencyMs}ms · Cost: ${model.costPer1kTokens}/1k
        </span>
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
          v{model.version}
        </span>
      </div>
    </article>
  );
}
