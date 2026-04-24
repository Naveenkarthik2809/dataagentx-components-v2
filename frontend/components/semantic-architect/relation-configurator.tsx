"use client";

import { Icon } from "@/components/ui/icon";
import { CardinalityBadge } from "@/components/semantic-architect/cardinality-badge";
import { JoinTypeToggle } from "@/components/semantic-architect/join-type-toggle";
import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";
import type { Relationship } from "@/lib/semantic-architect/types";

export interface RelationConfiguratorProps {
  relationship: Relationship;
}

export function RelationConfigurator({ relationship }: RelationConfiguratorProps) {
  const updateRelationshipJoinType = useSemanticArchitectStore(
    (s) => s.updateRelationshipJoinType,
  );

  return (
    <div className="flex flex-col gap-6">
      {/* Entity cards with cardinality badge */}
      <div className="flex items-center gap-4">
        <div className="flex-1 border border-outline-variant bg-surface-container-lowest p-4 shadow-brutalist">
          <div className="flex items-center gap-2">
            <Icon name="table_chart" size={20} className="text-primary" />
            <span className="font-label text-on-surface">
              {relationship.sourceEntity}
            </span>
          </div>
        </div>

        <CardinalityBadge cardinality={relationship.cardinality} />

        <div className="flex-1 border border-outline-variant bg-surface-container-lowest p-4 shadow-brutalist">
          <div className="flex items-center gap-2">
            <Icon name="table_chart" size={20} className="text-primary" />
            <span className="font-label text-on-surface">
              {relationship.targetEntity}
            </span>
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
              readOnly
              className="border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface focus:border-primary focus:outline-none"
            >
              <option>{relationship.primaryKey}</option>
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[length:var(--text-body-sm)] text-on-surface-variant">
              Foreign Key
            </span>
            <select
              value={relationship.foreignKey}
              readOnly
              className="border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface focus:border-primary focus:outline-none"
            >
              <option>{relationship.foreignKey}</option>
            </select>
          </label>
        </div>
      </section>

      {/* Cardinality */}
      <section>
        <h4 className="mb-2 font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          Cardinality
        </h4>
        <div className="grid grid-cols-2 gap-4">
          <div className="flex flex-col gap-1">
            <span className="text-[length:var(--text-body-sm)] text-on-surface-variant">
              Source
            </span>
            <span className="border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface">
              {relationship.sourceEntity}
            </span>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-[length:var(--text-body-sm)] text-on-surface-variant">
              Target
            </span>
            <span className="border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface">
              {relationship.targetEntity}
            </span>
          </div>
        </div>
      </section>

      {/* Join Type */}
      <section>
        <h4 className="mb-2 font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          Join Type
        </h4>
        <JoinTypeToggle
          value={relationship.joinType}
          onChange={(type) =>
            updateRelationshipJoinType(relationship.id, type)
          }
        />
      </section>

      {/* Alias */}
      <label className="flex flex-col gap-1">
        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          Alias Generator
        </span>
        <input
          type="text"
          defaultValue={relationship.alias}
          className="border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface focus:border-primary focus:outline-none"
        />
      </label>

      {/* Footer */}
      <div className="flex items-center justify-between border-t border-outline-variant pt-4">
        <button
          type="button"
          className="px-4 py-2 font-label text-error transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Remove Link
        </button>
        <div className="flex gap-2">
          <button
            type="button"
            className="border border-outline-variant bg-surface px-4 py-2 font-label text-on-surface transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Cancel
          </button>
          <button
            type="button"
            className="bg-primary px-4 py-2 font-label text-on-primary transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Confirm Relation
          </button>
        </div>
      </div>
    </div>
  );
}
