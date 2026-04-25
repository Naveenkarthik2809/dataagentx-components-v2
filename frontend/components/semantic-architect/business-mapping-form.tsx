"use client";

import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";
import { SqlDisplay } from "@/components/semantic-architect/sql-display";
import { GovernanceTag } from "@/components/semantic-architect/governance-tag";
import type { GovernanceTagType } from "@/lib/semantic-architect/types";

const TABS = [
  { key: "calculation" as const, label: "Custom Calculation" },
  { key: "properties" as const, label: "Properties" },
  { key: "governance" as const, label: "Governance" },
];

const GOVERNANCE_TAGS: GovernanceTagType[] = [
  "PII", "PHI", "Confidential", "Public", "Internal",
];

export function BusinessMappingForm() {
  const mappingActiveTab = useSemanticArchitectStore((s) => s.mappingActiveTab);
  const setMappingActiveTab = useSemanticArchitectStore((s) => s.setMappingActiveTab);
  const mappedEntities = useSemanticArchitectStore((s) => s.mappedEntities);
  const selectedMappedEntityId = useSemanticArchitectStore((s) => s.selectedMappedEntityId);
  const toggleGovernanceTag = useSemanticArchitectStore((s) => s.toggleGovernanceTag);
  const updateMappedEntity = useSemanticArchitectStore((s) => s.updateMappedEntity);

  const entity = mappedEntities.find((e) => e.id === selectedMappedEntityId) ?? mappedEntities[0];

  if (!entity) return null;

  return (
    <div className="flex flex-col gap-4">
      {/* Tabs */}
      <div className="flex gap-1" role="tablist" aria-label="Mapping form tabs">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={mappingActiveTab === tab.key}
            onClick={() => setMappingActiveTab(tab.key)}
            className={`px-4 py-2 font-label text-[length:var(--text-label-sm)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              mappingActiveTab === tab.key
                ? "bg-primary text-on-primary"
                : "bg-surface-container-low text-on-surface-variant"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div role="tabpanel">
        {mappingActiveTab === "calculation" && (
          <div className="flex flex-col gap-4">
            <label className="flex flex-col gap-1">
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                Business Name
              </span>
              <input
                type="text"
                value={entity.businessName}
                onChange={(e) => updateMappedEntity(entity.id, { businessName: e.target.value })}
                className="border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface focus:border-primary focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                Data Type
              </span>
              <select
                value={entity.dataType}
                onChange={(e) => updateMappedEntity(entity.id, { dataType: e.target.value })}
                className="border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface focus:border-primary focus:outline-none"
              >
                <option value="string">String</option>
                <option value="integer">Integer</option>
                <option value="decimal">Decimal</option>
                <option value="currency">Currency</option>
                <option value="boolean">Boolean</option>
                <option value="timestamp">Timestamp</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                SQL Expression
              </span>
              <textarea
                value={entity.sqlExpression}
                onChange={(e) => updateMappedEntity(entity.id, { sqlExpression: e.target.value })}
                spellCheck={false}
                rows={3}
                className="w-full resize-y border border-outline-variant bg-surface-container-low p-3 font-mono text-[length:var(--text-body-sm)] text-on-surface focus:border-primary focus:outline-none"
              />
            </label>
          </div>
        )}

        {mappingActiveTab === "properties" && (
          <div className="flex flex-col gap-4">
            <label className="flex flex-col gap-1">
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                Retention Policy
              </span>
              <select
                value={entity.retentionPolicy}
                onChange={(e) => updateMappedEntity(entity.id, { retentionPolicy: e.target.value })}
                className="border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface focus:border-primary focus:outline-none"
              >
                <option value="1 year">1 year</option>
                <option value="3 years">3 years</option>
                <option value="5 years">5 years</option>
                <option value="7 years">7 years</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                Access Level
              </span>
              <select
                value={entity.accessLevel}
                onChange={(e) => updateMappedEntity(entity.id, { accessLevel: e.target.value })}
                className="border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface focus:border-primary focus:outline-none"
              >
                <option value="All Teams">All Teams</option>
                <option value="Restricted">Restricted</option>
                <option value="Finance Team">Finance Team</option>
              </select>
            </label>
          </div>
        )}

        {mappingActiveTab === "governance" && (
          <div className="flex flex-col gap-2">
            <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
              Governance Tags
            </span>
            <div className="flex flex-wrap gap-2">
              {GOVERNANCE_TAGS.map((tag) => (
                <GovernanceTag
                  key={tag}
                  tag={tag}
                  active={entity.governanceTags.includes(tag)}
                  onToggle={() => toggleGovernanceTag(entity.id, tag)}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
