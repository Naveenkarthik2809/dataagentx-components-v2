"use client";

import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";
import { CardinalityBadge } from "@/components/semantic-architect/cardinality-badge";
import { RelationConfigurator } from "@/components/semantic-architect/relation-configurator";
import { Icon } from "@/components/ui/icon";

export function StepRelations() {
  const relationships = useSemanticArchitectStore((s) => s.relationships);
  const selectedRelationshipId = useSemanticArchitectStore((s) => s.selectedRelationshipId);
  const selectRelationship = useSemanticArchitectStore((s) => s.selectRelationship);

  const selectedRelationship = relationships.find(
    (r) => r.id === selectedRelationshipId,
  );

  return (
    <div className="flex h-full min-h-0 flex-1 overflow-hidden">
      {/* Left panel — relationship list */}
      <nav className="flex w-64 shrink-0 flex-col gap-1 overflow-auto border-r border-outline-variant bg-surface p-3">
        {relationships.map((rel) => {
          const isSelected = rel.id === selectedRelationshipId;
          return (
            <button
              key={rel.id}
              type="button"
              onClick={() => selectRelationship(rel.id)}
              className={`flex flex-col gap-1 px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                isSelected
                  ? "border-l-2 border-primary bg-primary/10"
                  : "bg-surface"
              }`}
            >
              <div className="flex items-center gap-2">
                <CardinalityBadge cardinality={rel.cardinality} />
              </div>
              <span className="text-[length:var(--text-body-sm)] text-on-surface">
                {rel.sourceEntity} → {rel.targetEntity}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Main area */}
      <div className="flex-1 overflow-auto p-6">
        {selectedRelationship ? (
          <RelationConfigurator relationship={selectedRelationship} />
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 py-16 text-on-surface-variant">
            <Icon name="link" size={48} />
            <p>Select a relationship to configure</p>
          </div>
        )}
      </div>
    </div>
  );
}
