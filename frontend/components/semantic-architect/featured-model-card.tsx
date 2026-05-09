"use client";

import Link from "next/link";
import type { DataModel } from "@/lib/semantic-architect/types";
import { Icon } from "@/components/ui/icon";
import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";

const statusColorMap: Record<string, string> = {
  active: "text-tertiary",
  draft: "text-primary",
  deprecated: "text-on-surface-variant",
};

interface FeaturedModelCardProps {
  model: DataModel;
}

export function FeaturedModelCard({ model }: FeaturedModelCardProps) {
  const statusColor = statusColorMap[model.status] ?? "text-on-surface-variant";
  const draftSavedAt = useSemanticArchitectStore((s) => s.draftSavedAt);

  return (
    <div className="bg-surface-container-lowest shadow-brutalist border-l-4 border-primary flex flex-col lg:flex-row gap-6 p-6">
      {/* Left: Model Info */}
      <div className="flex-1 flex flex-col gap-4">
        <div className="flex items-center gap-3 flex-wrap">
          <h2 className="font-headline text-[length:var(--text-title-md)] text-on-surface">
            {model.name}
          </h2>
          <span className="px-2 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
            {model.version}
          </span>
          <span className={`font-label text-[length:var(--text-label-sm)] uppercase tracking-widest ${statusColor}`}>
            {model.status.toUpperCase()}
          </span>
        </div>

        <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
          {model.description}
        </p>

        <div className="flex items-center gap-6 font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          <span className="flex items-center gap-1">
            <Icon name="group" size={16} />
            {model.team}
          </span>
          <span className="flex items-center gap-1">
            <Icon name="schedule" size={16} />
            {draftSavedAt ? `Saved ${new Date(draftSavedAt).toLocaleTimeString()}` : model.lastActivity}
          </span>
          <span className="flex items-center gap-1">
            <Icon name="database" size={16} />
            {model.entityCount} entities
          </span>
        </div>

        <div className="flex items-center gap-3 mt-2">
          <Link
            href="/models/semantic/builder"
            className="px-4 py-2 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist hover:opacity-90 transition-opacity"
          >
            EDIT
          </Link>
          <Link
            href="/models/semantic/builder"
            className="px-4 py-2 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist hover:opacity-90 transition-opacity"
          >
            DEPLOY
          </Link>
        </div>
      </div>

      {/* Right: Schema Diagram Placeholder */}
      <div className="w-full lg:w-72 h-48 bg-surface-container-high flex flex-col items-center justify-center gap-2">
        <Icon name="schema" size={32} className="text-on-surface-variant" />
        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          Schema Diagram
        </span>
      </div>
    </div>
  );
}
