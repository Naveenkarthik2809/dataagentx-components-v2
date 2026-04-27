"use client";

import { Icon } from "@/components/ui/icon";
import type { DomainModel } from "@/lib/mock/generators";
import { useDomainModelerStore } from "@/stores/domain-modeler-store";

interface DomainModelCardProps {
  model: DomainModel;
  onOpen: () => void;
  onEdit?: () => void;
}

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

export function DomainModelCard({ model, onOpen, onEdit }: DomainModelCardProps) {
  const iconName = industryIconMap[model.industry] ?? "account_tree";
  const draftSavedAt = useDomainModelerStore((s) => s.draftSavedAt);
  const completedStages = useDomainModelerStore((s) => s.completedStages);
  const removeModel = useDomainModelerStore((s) => s.remove);

  const isDraft = !!draftSavedAt[model.id];
  const completed = completedStages[model.id];
  const stageCount = completed?.size ?? 0;
  const isActive = stageCount >= 4;

  // Determine status
  const status = isActive ? "ACTIVE" : isDraft ? "DRAFT" : model.tags.length > 0 ? model.tags[0] : "";
  const statusColor = isActive ? "text-tertiary" : isDraft ? "text-on-surface-variant" : "text-primary";

  return (
    <div className="bg-surface-container-lowest shadow-brutalist p-5 flex flex-col">
      {/* Top row: tags + version */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          {status && (
            <span className={`font-label text-[length:var(--text-label-sm)] uppercase tracking-widest ${statusColor}`}>
              {status}
            </span>
          )}
          {model.industry && (
            <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
              {model.industry}
            </span>
          )}
        </div>
        <span className="bg-surface-container-high px-2 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase">
          V{model.version}
        </span>
      </div>

      {/* Title */}
      <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface mb-2">
        {model.name}
      </h3>

      {/* Action buttons */}
      <div className="flex items-center gap-2 mt-auto pt-3">
        <button type="button" onClick={onEdit ?? onOpen}
          className="bg-primary text-on-primary px-3 py-1.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist">
          {isDraft ? "EDIT" : "MANAGE"}
        </button>
        <button type="button" onClick={onOpen}
          className="bg-primary text-on-primary px-3 py-1.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist">
          VIEW
        </button>
        <button type="button" onClick={() => removeModel(model.id)}
          className="ml-auto text-on-surface-variant hover:text-error p-1" aria-label="Delete model">
          <Icon name="delete_outline" size={18} />
        </button>
      </div>
    </div>
  );
}
