"use client";

import { Icon } from "@/components/ui/icon";
import type { DomainModel } from "@/lib/mock/generators";

interface DomainModelCardProps {
  model: DomainModel;
  onOpen: () => void;
}

/** Map industry to a Material Symbols icon */
const industryIconMap: Record<string, string> = {
  healthcare: "local_hospital",
  insurance: "add_circle",
  manufacturing: "precision_manufacturing",
  retail: "storefront",
  finance: "account_balance",
  logistics: "local_shipping",
  energy: "bolt",
  telecommunications: "cell_tower",
};

export function DomainModelCard({ model, onOpen }: DomainModelCardProps) {
  const iconName = industryIconMap[model.industry] ?? "account_tree";

  return (
    <div className="bg-surface-container-lowest shadow-brutalist p-6 flex flex-col">
      {/* Icon */}
      <div className="w-12 h-12 bg-primary flex items-center justify-center mb-4">
        <Icon name={iconName} className="text-on-primary" size={24} />
      </div>

      {/* Title */}
      <h3 className="font-headline text-[length:var(--text-title-lg)] text-on-surface mb-2">
        {model.name}
      </h3>

      {/* Description */}
      <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant line-clamp-4 flex-1">
        {model.description}
      </p>

      {/* Footer */}
      <div className="flex items-center justify-between mt-6 pt-4 border-t border-outline-variant/50">
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
          V{model.version} • {model.entities.length} ENTITIES
        </span>
        <button
          onClick={onOpen}
          type="button"
          className="border-2 border-outline text-on-surface px-4 py-1.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest hover:border-primary hover:text-primary transition-colors"
        >
          OPEN MODEL
        </button>
      </div>
    </div>
  );
}
