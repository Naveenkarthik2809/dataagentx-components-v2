"use client";

import { useState, useMemo } from "react";
import { Icon } from "@/components/ui/icon";
import { JoinTypeToggle } from "@/components/semantic-architect/join-type-toggle";
import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";
import type { Relationship, Cardinality } from "@/lib/semantic-architect/types";

const CARDINALITY_OPTIONS: Cardinality[] = ["1:1", "1:N", "N:1", "N:M"];
const EDITOR_TABS = [
  { key: "visual" as const, label: "Visual Picker", icon: "tune" },
  { key: "sql" as const, label: "SQL Editor", icon: "code" },
  { key: "ai" as const, label: "AI Assistant", icon: "auto_awesome" },
];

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

  const [activeTab, setActiveTab] = useState<"visual" | "sql" | "ai">("visual");
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiResponse, setAiResponse] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const selectedTables = useMemo(() => tables.filter((t) => t.selected), [tables]);
  const sourceTable = selectedTables.find((t) => t.name === relationship.sourceEntity);
  const targetTable = selectedTables.find((t) => t.name === relationship.targetEntity);

  const joinExpression = `SELECT * FROM ${relationship.sourceEntity} ${relationship.joinType} JOIN ${relationship.targetEntity} ON ${relationship.sourceEntity}.${relationship.primaryKey || "<primary_key>"} = ${relationship.targetEntity}.${relationship.foreignKey || "<foreign_key>"}`;

  const handleAiGenerate = () => {
    if (!aiPrompt.trim()) return;
    setAiLoading(true);
    setAiResponse(null);
    setTimeout(() => {
      setAiResponse(
        `-- AI Generated join for: ${aiPrompt}\nSELECT *\nFROM ${relationship.sourceEntity}\n${relationship.joinType} JOIN ${relationship.targetEntity}\n  ON ${relationship.sourceEntity}.${relationship.primaryKey || "id"} = ${relationship.targetEntity}.${relationship.foreignKey || "id"}\n-- WHERE /* condition based on: ${aiPrompt} */;`,
      );
      setAiLoading(false);
    }, 1200);
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Editor tabs */}
      <div className="flex shrink-0 gap-1 border-b border-outline-variant px-4 py-2">
        {EDITOR_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-label text-[length:var(--text-label-sm)] rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              activeTab === tab.key
                ? "bg-primary text-on-primary"
                : "bg-surface-container-low text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <Icon name={tab.icon} size={14} />
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-auto p-4">
        {/* ── Visual Picker ── */}
        {activeTab === "visual" && (
          <div className="flex flex-col gap-6">
            {/* Entity cards with cardinality badge */}
            <div className="flex items-center gap-4">
              <div className="flex-1 border border-outline-variant/30 bg-surface-container-lowest p-4 rounded-lg shadow-card">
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

              <div className="flex-1 border border-outline-variant/30 bg-surface-container-lowest p-4 rounded-lg shadow-card">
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
                    className="border border-outline-variant bg-surface-container-lowest px-3 py-2 rounded-lg text-on-surface focus:border-primary focus:outline-none"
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
                    className="border border-outline-variant bg-surface-container-lowest px-3 py-2 rounded-lg text-on-surface focus:border-primary focus:outline-none"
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
                className="border border-outline-variant bg-surface-container-lowest px-3 py-2 rounded-lg text-on-surface focus:border-primary focus:outline-none"
              />
            </label>

            {/* Footer */}
            <div className="flex items-center justify-between border-t border-outline-variant pt-4">
              <button
                type="button"
                onClick={() => removeRelationship(relationship.id)}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-lg font-label text-error transition-colors"
              >
                <Icon name="delete" size={16} />
                Remove Relation
              </button>
            </div>
          </div>
        )}

        {/* ── SQL Editor ── */}
        {activeTab === "sql" && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">SQL Expression</span>
            </div>
            <textarea
              value={joinExpression}
              readOnly
              spellCheck={false}
              rows={6}
              className="w-full resize-y border border-outline-variant bg-surface-container-low p-3 rounded-lg font-mono text-[length:var(--text-body-sm)] text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
        )}

        {/* ── AI Assistant ── */}
        {activeTab === "ai" && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Icon name="auto_awesome" size={16} className="text-primary" />
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">Describe the relationship you want to define</span>
            </div>
            <textarea
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="e.g. Join patients to their appointments using patient_id"
              rows={4}
              className="w-full resize-none border border-outline-variant bg-surface-container-lowest p-3 rounded-lg text-[length:var(--text-body-sm)] text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAiGenerate}
              disabled={!aiPrompt.trim() || aiLoading}
              className="inline-flex items-center gap-2 bg-primary px-4 py-2 rounded-lg font-label text-[length:var(--text-label-sm)] text-on-primary disabled:opacity-50"
            >
              {aiLoading ? <Icon name="hourglass_empty" size={14} /> : <Icon name="auto_awesome" size={14} />}
              {aiLoading ? "Generating…" : "Generate Join"}
            </button>
            {aiResponse && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">Generated Expression</span>
                  <button
                    type="button"
                    onClick={() => {
                      /* Apply AI-generated join — placeholder for future store integration */
                    }}
                    className="font-label text-[length:var(--text-label-sm)] text-primary hover:underline"
                  >
                    Apply
                  </button>
                </div>
                <pre className="overflow-auto border border-outline-variant bg-surface-container-low p-3 rounded-lg font-mono text-[length:var(--text-body-sm)] text-on-surface">
                  {aiResponse}
                </pre>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
