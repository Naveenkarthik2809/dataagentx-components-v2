"use client";

import type { Cardinality } from "@/lib/semantic-architect/types";

export interface CardinalityBadgeProps {
  cardinality: Cardinality;
}

export function CardinalityBadge({ cardinality }: CardinalityBadgeProps) {
  return (
    <span className="inline-flex items-center bg-surface-container-high px-2.5 py-0.5 font-mono text-[length:var(--text-label-sm)] text-on-surface">
      {cardinality}
    </span>
  );
}
