"use client";

import type { DataModel } from "@/lib/semantic-architect/types";
import { ModelCard } from "@/components/semantic-architect/model-card";

interface ModelCardGridProps {
  models: DataModel[];
}

export function ModelCardGrid({ models }: ModelCardGridProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {models.map((model) => (
        <ModelCard key={model.id} model={model} />
      ))}
    </div>
  );
}
