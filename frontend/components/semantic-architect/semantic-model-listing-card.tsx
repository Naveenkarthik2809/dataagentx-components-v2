"use client";

import { Icon } from "@/components/ui/icon";
import type { DataModel } from "@/lib/semantic-architect/types";

interface SemanticModelListingCardProps {
  model: DataModel;
  onOpen: () => void;
  showRunTime?: boolean;
}

const statusColorMap: Record<string, string> = {
  active: "bg-tertiary text-on-primary",
  draft: "bg-surface-container-high text-on-surface",
  deprecated: "bg-error text-on-primary",
};

export function SemanticModelListingCard({ model, onOpen, showRunTime }: SemanticModelListingCardProps) {
  return (
    <article className="bg-surface-container-lowest border border-outline-variant/30 shadow-sm p-3 flex flex-col">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-8 h-8 bg-surface-container-low flex items-center justify-center shrink-0 border border-outline-variant/15">
          <Icon name="schema" size={18} className="text-primary" filled />
        </div>
        <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface tracking-tight truncate flex-1 min-w-0">
          {model.name}
        </h3>
        <button type="button" onClick={onOpen} className="text-on-surface-variant hover:text-primary p-0.5 shrink-0 transition-colors" aria-label="View">
          <Icon name="open_in_new" size={14} />
        </button>
      </div>

      <div className="flex items-center gap-1.5 mb-3">
        <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant/60">Version</span>
        <span className="font-label text-[11px] font-bold text-on-surface-variant uppercase tracking-widest">
          {model.version ?? "—"}
        </span>
      </div>

      <div className="flex items-center justify-between border-t border-outline-variant/15 pt-2 mt-auto">
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant truncate">
          {model.entityCount} Entities
          {model.team ? ` · ${model.team}` : ""}
        </span>
        <span className={`px-2 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider shrink-0 ${statusColorMap[model.status] ?? ""}`}>
          {model.status}
        </span>
      </div>

      {showRunTime && model.lastActivity && (
        <div className="flex items-center gap-1 mt-2 text-on-surface-variant">
          <Icon name="schedule" size={12} />
          <span className="font-label text-[10px] uppercase tracking-widest">
            {model.lastActivity}
          </span>
        </div>
      )}
    </article>
  );
}
