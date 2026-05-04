"use client";

import { Icon } from "@/components/ui/icon";
import type { Relationship } from "@/lib/semantic-architect/types";

export interface RelationshipSummaryViewProps {
  relationships: Relationship[];
}

export function RelationshipSummaryView({
  relationships,
}: RelationshipSummaryViewProps) {
  if (relationships.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 py-12 text-on-surface-variant">
        <Icon name="link" size={32} />
        <p className="text-[length:var(--text-body-sm)]">
          No relationships defined yet
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-[length:var(--text-label-sm)] font-medium text-on-surface-variant uppercase tracking-wide px-1">
        Relationships
      </h3>

      {relationships.map((rel) => (
        <div
          key={rel.id}
          className="flex items-center gap-2 rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2"
        >
          {/* Source entity */}
          <span className="inline-flex items-center gap-1 text-[length:var(--text-body-sm)] text-on-surface font-medium shrink-0">
            <Icon name="table" size={14} />
            {rel.sourceEntity}
          </span>

          {/* Connecting line with cardinality and join type */}
          <span className="flex-1 flex items-center gap-1 text-[length:var(--text-label-sm)] text-on-surface-variant whitespace-nowrap overflow-hidden">
            <span className="border-t border-on-surface-variant flex-1 min-w-2" />
            <span>
              {rel.cardinality} ({rel.joinType} join)
            </span>
            <span className="border-t border-on-surface-variant flex-1 min-w-2" />
            <span>›</span>
          </span>

          {/* Target entity */}
          <span className="inline-flex items-center gap-1 text-[length:var(--text-body-sm)] text-on-surface font-medium shrink-0">
            <Icon name="table" size={14} />
            {rel.targetEntity}
          </span>
        </div>
      ))}
    </div>
  );
}
