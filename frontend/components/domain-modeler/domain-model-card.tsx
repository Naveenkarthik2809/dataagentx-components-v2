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
  active: "bg-[#34c759]/10 text-[#34c759]",
  deployed: "bg-[#34c759]/10 text-[#34c759]",
  draft: "bg-surface-container-low text-on-surface-variant",
  deprecated: "bg-error/10 text-error",
};

export function DomainModelCard({ model, onOpen, showRunTime }: DomainModelCardProps) {
  const iconName = industryIconMap[model.industry] ?? "account_tree";

  const statusLabel = model.tags.includes("DEPLOYED")
    ? "active"
    : model.tags.includes("DRAFT")
    ? "draft"
    : "draft";

  return (
    <article className="bg-surface-container-lowest border border-outline-variant/15 rounded-xl shadow-card hover:shadow-card-hover p-4 flex flex-col transition-all">
      <div className="flex items-center gap-2.5 mb-3">
        <div className="w-8 h-8 bg-primary/8 flex items-center justify-center shrink-0 rounded-lg">
          <Icon name={iconName} size={18} className="text-primary" filled />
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
          {model.entities.length} Entities
        </span>
        <span className={`text-xs font-medium rounded-full px-3 py-1 shrink-0 ${statusColorMap[statusLabel] ?? "bg-surface-container-low text-on-surface-variant"}`}>
          {statusLabel}
        </span>
      </div>

      {showRunTime && model.updatedAt && (
        <div className="flex items-center gap-1.5 mt-2.5 pt-2 border-t border-outline-variant/10 text-on-surface-variant">
          <Icon name="schedule" size={12} />
          <span className="text-xs font-medium">
            {new Date(model.updatedAt).toLocaleDateString()}
          </span>
        </div>
      )}
    </article>
  );
}
