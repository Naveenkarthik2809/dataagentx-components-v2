"use client";

import { Icon } from "@/components/ui/icon";
import type { DataModel } from "@/lib/semantic-architect/types";

interface SemanticModelListingCardProps {
  model: DataModel;
  onOpen: () => void;
}

const statusColorMap: Record<string, string> = {
  active: "bg-tertiary text-on-primary",
  draft: "bg-surface-container-high text-on-surface",
  deprecated: "bg-error text-on-primary",
};

export function SemanticModelListingCard({ model, onOpen }: SemanticModelListingCardProps) {
  return (
    <article className="bg-surface-container-lowest border border-outline-variant/30 p-3 flex flex-col relative">
      <button type="button" onClick={onOpen} className="absolute top-3 right-3 text-on-surface-variant hover:text-primary p-1 transition-colors" aria-label="View">
        <Icon name="open_in_new" size={16} />
      </button>

      <div className="w-8 h-8 bg-surface-container-low flex items-center justify-center mb-2 border border-outline-variant/15">
        <Icon name="schema" size={18} className="text-primary" filled />
      </div>

      <div className="flex items-center gap-2 mb-1">
        <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface tracking-tight break-words">
          {model.name}
        </h3>
        <span className={`px-2 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider shrink-0 ${statusColorMap[model.status] ?? ""}`}>
          {model.status}
        </span>
      </div>

      <p className="font-body text-[11px] text-on-surface-variant mb-2 flex-1 line-clamp-2">
        {model.description}
      </p>

      <div className="flex items-center justify-between border-t border-outline-variant/15 pt-2 mt-auto">
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
          {model.version} · {model.entityCount} Entities · {model.team}
        </span>
      </div>
    </article>
  );
}
