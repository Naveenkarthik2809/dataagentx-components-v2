"use client";

import { Icon } from "@/components/ui/icon";
import type { DomainModel } from "@/lib/mock/generators";

interface DomainModelCardProps {
  model: DomainModel;
  onOpen: () => void;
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

const statusColorMap: Record<string, string> = {
  active: "bg-tertiary text-on-primary",
  deployed: "bg-tertiary text-on-primary",
  draft: "bg-surface-container-high text-on-surface",
  deprecated: "bg-error text-on-primary",
};

export function DomainModelCard({ model, onOpen, showRunTime }: DomainModelCardProps) {
  const iconName = industryIconMap[model.industry] ?? "account_tree";

  const statusLabel = model.tags.includes("DEPLOYED")
    ? "deployed"
    : model.tags.includes("DRAFT")
    ? "draft"
    : model.status ?? "draft";

  return (
    <article className="bg-surface-container-lowest border border-outline-variant/30 shadow-sm p-3 flex flex-col">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-8 h-8 bg-surface-container-low flex items-center justify-center shrink-0 border border-outline-variant/15">
          <Icon name={iconName} size={18} className="text-primary" filled />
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
          {model.entities.length} Entities
        </span>
        <span className={`px-2 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider shrink-0 ${statusColorMap[statusLabel] ?? "bg-surface-container-high text-on-surface"}`}>
          {statusLabel}
        </span>
      </div>

      {showRunTime && model.updatedAt && (
        <div className="flex items-center gap-1 mt-2 text-on-surface-variant">
          <Icon name="schedule" size={12} />
          <span className="font-label text-[10px] uppercase tracking-widest">
            {new Date(model.updatedAt).toLocaleDateString()}
          </span>
        </div>
      )}
    </article>
  );
}
