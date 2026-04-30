"use client";

import { Icon } from "@/components/ui/icon";
import type { DataModel } from "@/lib/semantic-architect/types";
import { useSemanticModelStore } from "@/stores/semantic-model-store";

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

export function SemanticModelListingCard({ model, onOpen, showRunTime = false }: SemanticModelListingCardProps) {
  const removeModel = useSemanticModelStore((s) => s.remove);

  return (
    <article className="bg-surface-container-lowest border border-outline-variant/30 p-4 flex flex-col shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform relative overflow-hidden group">
      <div className="absolute top-0 right-0 w-20 h-20 bg-surface-container-low -mr-4 -mt-4 rotate-12 transition-transform group-hover:rotate-45" />

      <div className="w-10 h-10 bg-surface-container-low flex items-center justify-center mb-3 border border-outline-variant/15 relative z-10">
        <Icon name="schema" size={20} className="text-primary" filled />
      </div>

      <div className="flex items-center gap-2 mb-2 relative z-10">
        <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface tracking-tight break-words">
          {model.name}
        </h3>
        <span className={`px-2 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider shrink-0 ${statusColorMap[model.status] ?? ""}`}>
          {model.status}
        </span>
      </div>

      {showRunTime ? (
        <div className="flex items-center gap-1.5 mb-3 flex-1 relative z-10">
          <Icon name="schedule" size={13} className="text-on-surface-variant shrink-0" />
          <span className="font-label text-xs text-on-surface-variant uppercase tracking-widest">
            Last run: {model.lastActivity || "—"}
          </span>
        </div>
      ) : (
        <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mb-3 flex-1 relative z-10 line-clamp-2">
          {model.description}
        </p>
      )}

      <div className="flex items-center justify-between border-t border-outline-variant/15 pt-3 mt-auto relative z-10">
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
          {model.version} · {model.entityCount} Entities · {model.team}
        </span>
        <div className="flex items-center gap-2">
          <button type="button" onClick={(e) => { e.stopPropagation(); removeModel(model.id); }}
            className="text-on-surface-variant hover:text-error p-1 transition-colors" aria-label="Delete model">
            <Icon name="delete_outline" size={18} />
          </button>
          <button type="button" onClick={onOpen}
            className="border border-outline-variant text-on-surface font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest px-4 py-2 hover:bg-primary hover:text-on-primary hover:border-primary transition-colors flex items-center gap-1.5">
            <Icon name="visibility" size={14} />
            View
          </button>
        </div>
      </div>
    </article>
  );
}
