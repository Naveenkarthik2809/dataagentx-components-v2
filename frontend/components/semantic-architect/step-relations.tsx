"use client";

import { useMemo } from "react";
import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";
import { CardinalityBadge } from "@/components/semantic-architect/cardinality-badge";
import { RelationConfigurator } from "@/components/semantic-architect/relation-configurator";
import { RelationshipSummaryView } from "@/components/semantic-architect/relationship-summary-view";
import { Icon } from "@/components/ui/icon";

export function StepRelations() {
  const tables = useSemanticArchitectStore((s) => s.tables);
  const relationships = useSemanticArchitectStore((s) => s.relationships);
  const selectedRelationshipId = useSemanticArchitectStore((s) => s.selectedRelationshipId);
  const selectRelationship = useSemanticArchitectStore((s) => s.selectRelationship);
  const addRelationship = useSemanticArchitectStore((s) => s.addRelationship);

  const selectedTables = useMemo(() => tables.filter((t) => t.selected), [tables]);

  const selectedRelationship = relationships.find(
    (r) => r.id === selectedRelationshipId,
  );

  const handleAddRelation = () => {
    const src = selectedTables[0];
    const tgt = selectedTables[1] ?? selectedTables[0];
    const id = `rel-${Date.now()}`;
    addRelationship({
      sourceEntity: src.name,
      targetEntity: tgt.name,
      cardinality: "1:N",
      primaryKey: src.columns[0]?.name ?? "",
      foreignKey: tgt.columns[0]?.name ?? "",
      joinType: "left",
      alias: `${src.name}_${tgt.name}`.toLowerCase(),
    });
    // Select the newly created relation — use setTimeout so store updates first
    setTimeout(() => {
      const latest = useSemanticArchitectStore.getState().relationships;
      const newest = latest[latest.length - 1];
      if (newest) selectRelationship(newest.id);
    }, 0);
  };

  return (
    <div className="flex h-full min-h-0 flex-1 overflow-hidden">
      {/* Left panel — relationship list */}
      <nav className="flex w-60 shrink-0 flex-col gap-1 overflow-auto border-r border-outline-variant bg-surface p-3">
        {relationships.length === 0 && (
          <p className="px-2 py-4 text-[length:var(--text-body-sm)] text-on-surface-variant">
            No relations defined yet.
          </p>
        )}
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

        <button
          type="button"
          onClick={handleAddRelation}
          disabled={selectedTables.length < 2}
          className="mt-2 inline-flex items-center gap-1 px-3 py-2 text-left text-[length:var(--text-body-sm)] text-primary transition-colors hover:bg-primary/5 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Icon name="add" size={16} />
          Add Relation
        </button>
        {selectedTables.length < 2 && (
          <p className="px-2 text-[length:var(--text-label-sm)] text-on-surface-variant">
            Select at least 2 entities in Step 1
          </p>
        )}
      </nav>

      {/* Main area — two-column layout */}
      <div className="flex flex-1 min-w-0 overflow-hidden">
        {/* Left: Configurator (constrained) */}
        <div className="flex-1 overflow-auto p-4">
          <div className="max-w-[600px] max-h-[70vh] overflow-y-auto">
            {selectedRelationship ? (
              <RelationConfigurator relationship={selectedRelationship} />
            ) : (
              <div className="flex flex-col items-center justify-center gap-2 py-16 text-on-surface-variant">
                <Icon name="link" size={48} />
                <p>{relationships.length === 0 ? "Add a relation to get started" : "Select a relationship to configure"}</p>
              </div>
            )}
          </div>
        </div>
        {/* Right: Summary */}
        <aside className="w-72 shrink-0 border-l border-outline-variant overflow-auto p-3 bg-surface-container-low">
          <RelationshipSummaryView relationships={relationships} />
        </aside>
      </div>
    </div>
  );
}
