"use client";

import { Icon } from "@/components/ui/icon";
import type { DomainModel } from "@/lib/mock/generators";

interface DomainModelCardProps {
  model: DomainModel;
  onOpen: () => void;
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

export function DomainModelCard({ model, onOpen }: DomainModelCardProps) {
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

      {/* Description */}
      <p className="font-body text-[11px] text-on-surface-variant mb-2 flex-1 line-clamp-2">
        {model.description}
      </p>

      {/* Footer */}
      <div className="flex items-center justify-between border-t border-outline-variant/15 pt-2 mt-auto">
        <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
          v{model.version} · {model.entities.length} Entities
        </span>
      </div>
    </article>
  );
}
