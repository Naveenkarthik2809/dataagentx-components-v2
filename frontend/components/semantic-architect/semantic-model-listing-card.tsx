"use client";

import { Icon } from "@/components/ui/icon";
import type { DataModel } from "@/lib/semantic-architect/types";

interface SemanticModelListingCardProps {
  model: DataModel;
  onOpen: () => void;
  showRunTime?: boolean;
}

const statusColorMap: Record<string, string> = {
  active: "bg-[#34c759]/10 text-[#34c759]",
  draft: "bg-surface-container-low text-on-surface-variant",
  deprecated: "bg-error/10 text-error",
};

export function SemanticModelListingCard({ model, onOpen, showRunTime }: SemanticModelListingCardProps) {
  return (
    <article className="bg-surface-container-lowest border border-outline-variant/15 rounded-xl shadow-card hover:shadow-card-hover p-4 flex flex-col transition-all">
      <div className="flex items-center gap-2.5 mb-3">
        <div className="w-8 h-8 bg-primary/8 flex items-center justify-center shrink-0 rounded-lg">
          <Icon name="schema" size={18} className="text-primary" filled />
        </div>
        <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface tracking-tight truncate flex-1 min-w-0">
          {model.name}
        </h3>
        <button type="button" onClick={onOpen} className="text-on-surface-variant hover:text-primary p-1 shrink-0 rounded-md hover:bg-surface-container-low transition-colors" aria-label="View">
          <Icon name="open_in_new" size={14} />
        </button>
      </div>

      <div className="flex items-center gap-1.5 mb-3">
        <span className="text-xs font-medium text-on-surface-variant/60">Version</span>
        <span className="text-xs font-medium text-on-surface-variant">
          {model.version ?? "—"}
        </span>
      </div>

      <div className="flex items-center justify-between border-t border-outline-variant/15 pt-3 mt-auto">
        <span className="text-xs font-medium text-on-surface-variant truncate">
          {model.entityCount} Entities
          {model.team ? ` · ${model.team}` : ""}
        </span>
        <span className={`text-xs font-medium rounded-full px-3 py-1 shrink-0 ${statusColorMap[model.status] ?? ""}`}>
          {model.status}
        </span>
      </div>

      {showRunTime && model.lastActivity && (
        <div className="flex items-center gap-1.5 mt-2.5 pt-2 border-t border-outline-variant/10 text-on-surface-variant">
          <Icon name="schedule" size={12} />
          <span className="text-xs font-medium">
            {model.lastActivity}
          </span>
        </div>
      )}
    </article>
  );
}
