"use client";

import { useMemo } from "react";
import { Icon } from "@/components/ui/icon";
import { CardinalityBadge } from "@/components/semantic-architect/cardinality-badge";
import { JoinTypeToggle } from "@/components/semantic-architect/join-type-toggle";
import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";
import type { Relationship, Cardinality } from "@/lib/semantic-architect/types";

const CARDINALITY_OPTIONS: Cardinality[] = ["1:1", "1:N", "N:1", "N:M"];

export interface RelationConfiguratorProps {
  relationship: Relationship;
}

export function RelationConfigurator({ relationship }: RelationConfiguratorProps) {
  const tables = useSemanticArchitectStore((s) => s.tables);
  const updateRelationshipJoinType = useSemanticArchitectStore((s) => s.updateRelationshipJoinType);
  const updateRelationshipAlias = useSemanticArchitectStore((s) => s.updateRelationshipAlias);
  const updateRelationshipKeys = useSemanticArchitectStore((s) => s.updateRelationshipKeys);
  const updateRelationship = useSemanticArchitectStore((s) => s.updateRelationship);
  const removeRelationship = useSemanticArchitectStore((s) => s.removeRelationship);

  const selectedTables = useMemo(() => tables.filter((t) => t.selected), [tables]);
  const sourceTable = selectedTables.find((t) => t.name === relationship.sourceEntity);
  const targetTable = selectedTables.find((t) => t.name === relationship.targetEntity);

  return (
    <div className="flex flex-col gap-6">
      {/* Entity cards with cardinality badge */}
      <div className="flex items-center gap-4">
        <div className="flex-1 border border-outline-variant bg-surface-container-lowest p-4 shadow-brutalist">
          <div className="flex items-center gap-2">
            <Icon name="table_chart" size={20} className="text-primary" />
            <select
              value={relationship.sourceEntity}
              onChange={(e) => updateRelationship(relationship.id, { sourceEntity: e.target.value, primaryKey: "" })}
              className="flex-1 border-none bg-transparent font-label text-on-surface focus:outline-none"
            >
              {selectedTables.map((t) => (
                <option key={t.id} value={t.name}>{t.name}</option>
              ))}
            </select>
          </div>
        </div>

        <select
          value={relationship.cardinality}
          onChange={(e) => updateRelationship(relationship.id, { cardinality: e.target.value as Cardinality })}
          className="border border-outline-variant bg-surface-container-high px-2.5 py-0.5 font-mono text-[length:var(--text-label-sm)] text-on-surface focus:outline-none"
        >
          {CARDINALITY_OPTIONS.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        <div className="flex-1 border border-outline-variant bg-surface-container-lowest p-4 shadow-brutalist">
          <div className="flex items-center gap-2">
            <Icon name="table_chart" size={20} className="text-primary" />
            <select
              value={relationship.targetEntity}
              onChange={(e) => updateRelationship(relationship.id, { targetEntity: e.target.value, foreignKey: "" })}
              className="flex-1 border-none bg-transparent font-label text-on-surface focus:outline-none"
            >
              {selectedTables.filter((t) => t.name !== relationship.sourceEntity).map((t) => (
                <option key={t.id} value={t.name}>{t.name}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Key Mapping */}
      <section>
        <h4 className="mb-2 font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          Key Mapping
        </h4>
        <div className="grid grid-cols-2 gap-4">
          <label className="flex flex-col gap-1">
            <span className="text-[length:var(--text-body-sm)] text-on-surface-variant">
              Primary Key
            </span>
            <select
              value={relationship.primaryKey}
              onChange={(e) => updateRelationshipKeys(relationship.id, e.target.value, relationship.foreignKey)}
              className="border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="">Select column...</option>
              {sourceTable?.columns.map((col) => (
                <option key={col.name} value={col.name}>{col.name}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[length:var(--text-body-sm)] text-on-surface-variant">
              Foreign Key
            </span>
            <select
              value={relationship.foreignKey}
              onChange={(e) => updateRelationshipKeys(relationship.id, relationship.primaryKey, e.target.value)}
              className="border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="">Select column...</option>
              {targetTable?.columns.map((col) => (
                <option key={col.name} value={col.name}>{col.name}</option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {/* Join Type */}
      <section>
        <h4 className="mb-2 font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          Join Type
        </h4>
        <JoinTypeToggle
          value={relationship.joinType}
          onChange={(type) => updateRelationshipJoinType(relationship.id, type)}
        />
      </section>

      {/* Alias */}
      <label className="flex flex-col gap-1">
        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          Alias
        </span>
        <input
          type="text"
          value={relationship.alias}
          onChange={(e) => updateRelationshipAlias(relationship.id, e.target.value)}
          className="border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface focus:border-primary focus:outline-none"
        />
      </label>

      {/* Footer */}
      <div className="flex items-center justify-between border-t border-outline-variant pt-4">
        <button
          type="button"
          onClick={() => removeRelationship(relationship.id)}
          className="inline-flex items-center gap-1 px-4 py-2 font-label text-error transition-colors"
        >
          <Icon name="delete" size={16} />
          Remove Relation
        </button>
      </div>
    </div>
  );
}
