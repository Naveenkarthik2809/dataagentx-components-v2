"use client";

import { Icon } from "@/components/ui/icon";
import type { DomainModel } from "@/lib/mock/generators";
import { useDomainModelerStore } from "@/stores/domain-modeler-store";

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
  const removeModel = useDomainModelerStore((s) => s.remove);

  return (
    <article className="bg-surface-container-lowest border border-outline-variant/30 p-4 flex flex-col shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform relative overflow-hidden group">
      {/* Decorative corner element */}
      <div className="absolute top-0 right-0 w-16 h-16 bg-surface-container-low -mr-3 -mt-3 rotate-12 transition-transform group-hover:rotate-45" />

      {/* Icon */}
      <div className="w-10 h-10 bg-surface-container-low flex items-center justify-center mb-3 border border-outline-variant/15 relative z-10">
        <Icon name={iconName} size={22} className="text-primary" filled />
      </div>

      {/* Title + Status */}
      <div className="flex items-center gap-2 mb-1.5 relative z-10">
        <h3 className="font-headline text-base font-bold text-on-surface tracking-tight break-words flex-1 min-w-0">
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
        <p className="font-body text-xs text-on-surface-variant mb-4 flex-1 relative z-10 line-clamp-2">
          {model.description}
        </p>
      )}

      {/* Footer */}
      <div className="flex items-center justify-between border-t border-outline-variant/15 pt-3 mt-auto relative z-10">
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
