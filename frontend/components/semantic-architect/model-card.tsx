"use client";

import Link from "next/link";
import type { DataModel } from "@/lib/semantic-architect/types";

const statusStyleMap: Record<string, string> = {
  active: "bg-tertiary/15 text-tertiary",
  draft: "bg-primary/15 text-primary",
  deprecated: "bg-surface-container-high text-on-surface-variant",
};

interface ModelCardProps {
  model: DataModel;
}

export function ModelCard({ model }: ModelCardProps) {
  const badgeStyle = statusStyleMap[model.status] ?? "bg-surface-container-high text-on-surface-variant";

  return (
    <div className="bg-surface-container-lowest shadow-brutalist p-5 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">
          {model.name}
        </span>
        <span className="px-2 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          {model.version}
        </span>
      </div>

      <div className="flex items-center gap-3">
        <span className={`px-2 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest ${badgeStyle}`}>
          {model.status.toUpperCase()}
        </span>
        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          {model.team}
        </span>
      </div>

      <div className="flex items-center gap-2 mt-auto pt-2">
        <Link
          href="/models/semantic/builder"
          className="px-4 py-2 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist hover:opacity-90 transition-opacity"
        >
          {model.status === "draft" ? "EDIT" : model.action}
        </Link>
        <Link
          href="/models/semantic/builder"
          className="px-4 py-2 border-2 border-outline text-on-surface font-label text-[length:var(--text-label-sm)] uppercase tracking-widest hover:border-primary transition-colors"
        >
          VIEW
        </Link>
      </div>
    </div>
  );
}
