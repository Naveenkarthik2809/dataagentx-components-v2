"use client";

import { Icon } from "@/components/ui/icon";
import type { DomainModel } from "@/lib/mock/generators";

interface DomainModelCardProps {
  model: DomainModel;
  onOpen: () => void;
  onEdit?: () => void;
  showRunTime?: boolean;
}

const industryIconMap: Record<string, string> = {
  healthcare: "local_hospital",
  insurance: "health_and_safety",
  manufacturing: "factory",
  retail: "storefront",
  finance: "account_balance",
  logistics: "local_shipping",
  energy: "bolt",
  telecommunications: "cell_tower",
};

export function DomainModelCard({ model, onOpen, onEdit, showRunTime = false }: DomainModelCardProps) {
  const iconName = industryIconMap[model.industry] ?? "account_tree";

  return (
    <article className="bg-surface-container-lowest border border-outline-variant/30 shadow-sm p-3 flex flex-col">
      <div className="flex items-center gap-2 mb-2">
        <div className="w-8 h-8 bg-surface-container-low flex items-center justify-center shrink-0 border border-outline-variant/15">
          <Icon name={iconName} size={18} className="text-primary" filled />
        </div>
        <h3 className="font-headline text-base font-bold text-on-surface tracking-tight truncate flex-1 min-w-0">
          {model.name}
        </h3>
        {model.tags.includes("DEPLOYED") && (
          <span className="bg-tertiary text-on-primary px-1.5 py-0.5 font-label text-[8px] font-bold uppercase tracking-wider shrink-0">
            Deployed
          </span>
        )}
        {model.tags.includes("DRAFT") && (
          <span className="bg-surface-container-high text-on-surface px-1.5 py-0.5 font-label text-[8px] font-bold uppercase tracking-wider shrink-0">
            Draft
          </span>
        )}
        <button type="button" onClick={onOpen} className="text-on-surface-variant hover:text-primary p-0.5 shrink-0 transition-colors" aria-label="View">
          <Icon name="open_in_new" size={14} />
        </button>
      </div>

      {/* Description / Last run */}
      {showRunTime ? (
        <div className="flex items-center gap-1.5 mb-4 flex-1 relative z-10">
          <Icon name="schedule" size={13} className="text-on-surface-variant shrink-0" />
          <span className="font-label text-xs text-on-surface-variant uppercase tracking-widest">
            Last run: {model.updatedAt ? new Date(model.updatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—"}
          </span>
        </div>
      ) : (
         <p className="font-body text-[11px] text-on-surface-variant mb-2 flex-1 line-clamp-2">
        {model.description}
      </p>
      )}

      {/* Footer */}
      <div className="flex items-center justify-between border-t border-outline-variant/15 pt-2 mt-auto">
        <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
          v{model.version} · {model.entities.length} Entities
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); removeModel(model.id); }}
            className="text-on-surface-variant hover:text-error p-0.5 transition-colors"
            aria-label="Delete model"
          >
            <Icon name="delete_outline" size={16} />
          </button>
          <button
            type="button"
            onClick={onOpen}
            className="border border-outline-variant text-on-surface font-label font-bold text-[10px] uppercase tracking-widest px-3 py-1.5 hover:bg-primary hover:text-on-primary hover:border-primary transition-colors flex items-center gap-1"
          >
            <Icon name="visibility" size={13} />
            View
          </button>
        </div>
      </div>
    </article>
  );
}
