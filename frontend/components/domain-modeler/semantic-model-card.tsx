"use client";

import { Icon } from "@/components/ui/icon";
import type { SemanticModel } from "@/lib/mock/generators";

interface SemanticModelCardProps {
  model: SemanticModel;
}

export function SemanticModelCard({ model }: SemanticModelCardProps) {
  return (
    <div className="bg-surface-container-lowest rounded-lg shadow-card p-4">
      <div className="flex items-center justify-between mb-2">
        <span className="bg-primary text-on-primary px-2 py-0.5 font-label text-[length:var(--text-label-sm)] font-medium rounded-full">
          {model.type}
        </span>
        <button type="button" className="text-on-surface-variant hover:text-primary">
          <Icon name="open_in_new" size={18} />
        </button>
      </div>
      <h4 className="font-headline text-[length:var(--text-title-sm)] text-on-surface mb-1">
        {model.name}
      </h4>
      <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
        {model.description}
      </p>
    </div>
  );
}
