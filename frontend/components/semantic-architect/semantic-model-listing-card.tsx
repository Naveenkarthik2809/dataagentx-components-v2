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

export function SemanticModelListingCard({ model, onOpen, showRunTime = false }: SemanticModelListingCardProps) {
  const removeModel = useSemanticModelStore((s) => s.remove);

  return (
    <article className="bg-surface-container-lowest border border-outline-variant/30 shadow-sm p-3 flex flex-col">
      <div className="flex items-center gap-2 mb-1">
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

      <p className="font-body text-[11px] text-on-surface-variant mb-2 flex-1 line-clamp-2">
        {model.description}
      </p>

      <div className="flex items-center justify-between border-t border-outline-variant/15 pt-2 mt-auto">
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant truncate">
          {model.version} · {model.entityCount} Entities · {model.team}
        </span>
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
