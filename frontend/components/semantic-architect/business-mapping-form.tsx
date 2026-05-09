"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";
import { GovernanceTag } from "@/components/semantic-architect/governance-tag";
import type { GovernanceTagType, MaskingPattern, EntityType } from "@/lib/semantic-architect/types";

const GOVERNANCE_TAGS: GovernanceTagType[] = ["PII", "PHI", "Confidential", "Public", "Internal"];
const MASKING_OPTIONS: MaskingPattern[] = ["none", "full", "partial", "hash", "redact"];
const EDITOR_TABS = [
  { key: "visual" as const, label: "Visual Picker", icon: "tune" },
  { key: "sql" as const, label: "SQL Editor", icon: "code" },
  { key: "ai" as const, label: "AI Assistant", icon: "auto_awesome" },
];

export function BusinessMappingForm() {
  const tables = useSemanticArchitectStore((s) => s.tables);
  const mappedEntities = useSemanticArchitectStore((s) => s.mappedEntities);
  const selectedMappedEntityId = useSemanticArchitectStore((s) => s.selectedMappedEntityId);
  const toggleGovernanceTag = useSemanticArchitectStore((s) => s.toggleGovernanceTag);
  const updateMappedEntity = useSemanticArchitectStore((s) => s.updateMappedEntity);
  const columnMaskings = useSemanticArchitectStore((s) => s.columnMaskings);
  const updateColumnMasking = useSemanticArchitectStore((s) => s.updateColumnMasking);

  const [activeTab, setActiveTab] = useState<"visual" | "sql" | "ai">("visual");
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiResponse, setAiResponse] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const entity = mappedEntities.find((e) => e.id === selectedMappedEntityId) ?? mappedEntities[0];
  const selectedTables = tables.filter((t) => t.selected);

  if (!entity) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 py-16 text-on-surface-variant">
        <Icon name="schema" size={40} />
        <p className="text-[length:var(--text-body-sm)]">Select an entity from the list to edit</p>
      </div>
    );
  }

  const handleAiGenerate = () => {
    if (!aiPrompt.trim()) return;
    setAiLoading(true);
    setAiResponse(null);
    setTimeout(() => {
      setAiResponse(
        `-- AI Generated for: ${aiPrompt}\nSELECT ${entity.sourceColumns.map((c) => `${c.table}.${c.column}`).join(",\n       ")}\nFROM ${entity.sourceColumns[0]?.table ?? "table"}\n-- WHERE <condition based on: ${aiPrompt}>`,
      );
      setAiLoading(false);
    }, 1200);
  };

  const toggleSourceColumn = (table: string, column: string) => {
    const exists = entity.sourceColumns.some((c) => c.table === table && c.column === column);
    const next = exists
      ? entity.sourceColumns.filter((c) => !(c.table === table && c.column === column))
      : [...entity.sourceColumns, { table, column }];
    const sqlExpr = next.map((c) => `${c.table}.${c.column}`).join(", ");
    updateMappedEntity(entity.id, { sourceColumns: next, sqlExpression: sqlExpr });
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
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-label text-[length:var(--text-label-sm)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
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

      {/* Tab content */}
      <div className="flex-1 overflow-auto p-4">
        {/* ── Visual Picker ── */}
        {activeTab === "visual" && (
          <div className="flex flex-col gap-4">
            {/* Business Name */}
            <label className="flex flex-col gap-1">
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">Attribute Definition</span>
              <input
                type="text"
                value={entity.businessName}
                onChange={(e) => updateMappedEntity(entity.id, { businessName: e.target.value })}
                className="border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface focus:border-primary focus:outline-none"
              />
            </label>

            {/* Data Type */}
            <label className="flex flex-col gap-1">
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">Data Type</span>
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

            {/* Entity Type */}
            <div className="flex flex-col gap-1">
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">Entity Type</span>
              <div className="flex gap-1">
                {(["dimension", "measure"] as EntityType[]).map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => updateMappedEntity(entity.id, { entityType: val })}
                    className={`px-4 py-1.5 font-label text-[length:var(--text-label-sm)] capitalize transition-colors ${entity.entityType === val ? "bg-primary text-on-primary" : "bg-surface-container-low text-on-surface-variant"}`}
                  >
                    {val}
                  </button>
                ))}
              </div>
            </div>

            {/* Governance Tags */}
            <div className="flex flex-col gap-1.5">
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">Governance Tags</span>
              <div className="flex flex-wrap gap-1.5">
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

            {/* Retention Policy */}
            <label className="flex flex-col gap-1">
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">Retention Policy</span>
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

            {/* Access Level */}
            <label className="flex flex-col gap-1">
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">Access Level</span>
              <select
                value={entity.accessLevel}
                onChange={(e) => updateMappedEntity(entity.id, { accessLevel: e.target.value })}
                className="border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface focus:border-primary focus:outline-none"
              >
                <option value="All Teams">All Teams</option>
                <option value="Restricted">Restricted</option>
                <option value="Finance Team">Finance Team</option>
                <option value="Clinical Team">Clinical Team</option>
              </select>
            </label>

            {/* Source Columns */}
            <div className="flex flex-col gap-1.5">
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">Source Columns</span>
              {selectedTables.length === 0 ? (
                <p className="text-[length:var(--text-body-sm)] text-on-surface-variant">Select entities in Step 1 first.</p>
              ) : (
                <div className="border border-outline-variant">
                  {selectedTables.map((table) => (
                    <div key={table.id} className="border-b border-outline-variant last:border-b-0">
                      <div className="bg-surface-container-low px-3 py-1.5 font-label text-[length:var(--text-label-sm)] text-on-surface">
                        {table.name}
                      </div>
                      {table.columns.map((col) => {
                        const checked = entity.sourceColumns.some((c) => c.table === table.name && c.column === col.name);
                        return (
                          <label key={col.name} className="flex items-center gap-2 px-3 py-1 text-[length:var(--text-body-sm)] hover:bg-surface-container-low cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleSourceColumn(table.name, col.name)}
                              className="accent-primary"
                            />
                            <span className="text-on-surface">{col.name}</span>
                            <span className="ml-auto font-mono text-[length:var(--text-label-sm)] text-on-surface-variant">{col.type}</span>
                          </label>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Column Masking */}
            {entity.sourceColumns.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                  <Icon name="visibility_off" size={14} className="mr-1 align-text-bottom text-primary" />
                  Column Masking
                </span>
                <div className="border border-outline-variant">
                  {entity.sourceColumns.map((sc) => {
                    const masking = columnMaskings.find((cm) => cm.column === sc.column && cm.entity === sc.table);
                    return (
                      <div key={`${sc.table}.${sc.column}`} className="flex items-center justify-between border-b border-outline-variant last:border-b-0 px-3 py-1.5 text-[length:var(--text-body-sm)]">
                        <span className="font-mono text-on-surface">{sc.table}.{sc.column}</span>
                        <select
                          value={masking?.currentPattern ?? "none"}
                          onChange={(e) => updateColumnMasking(sc.column, sc.table, e.target.value as MaskingPattern)}
                          className="border border-outline-variant bg-surface-container-lowest px-2 py-0.5 text-on-surface focus:border-primary focus:outline-none"
                        >
                          {MASKING_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── SQL Editor ── */}
        {activeTab === "sql" && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">SQL Expression</span>
              <button
                type="button"
                onClick={() => {
                  const trimmed = entity.sqlExpression.replace(/\s+/g, " ").trim();
                  updateMappedEntity(entity.id, { sqlExpression: trimmed });
                }}
                className="font-label text-[length:var(--text-label-sm)] text-primary hover:underline"
              >
                Format Code
              </button>
            </div>
            <textarea
              value={entity.sqlExpression}
              onChange={(e) => updateMappedEntity(entity.id, { sqlExpression: e.target.value })}
              spellCheck={false}
              rows={10}
              className="w-full resize-y border border-outline-variant bg-surface-container-low p-3 font-mono text-[length:var(--text-body-sm)] text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
        )}

        {/* ── AI Assistant ── */}
        {activeTab === "ai" && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Icon name="auto_awesome" size={16} className="text-primary" />
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">Describe what you want to calculate</span>
            </div>
            <textarea
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="e.g. Calculate total revenue minus discounts per customer region"
              rows={4}
              className="w-full resize-none border border-outline-variant bg-surface-container-lowest p-3 text-[length:var(--text-body-sm)] text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAiGenerate}
              disabled={!aiPrompt.trim() || aiLoading}
              className="inline-flex items-center gap-2 bg-primary px-4 py-2 font-label text-[length:var(--text-label-sm)] text-on-primary disabled:opacity-50"
            >
              {aiLoading ? <Icon name="hourglass_empty" size={14} /> : <Icon name="auto_awesome" size={14} />}
              {aiLoading ? "Generating…" : "Generate SQL"}
            </button>
            {aiResponse && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">Generated SQL</span>
                  <button
                    type="button"
                    onClick={() => updateMappedEntity(entity.id, { sqlExpression: aiResponse })}
                    className="font-label text-[length:var(--text-label-sm)] text-primary hover:underline"
                  >
                    Apply
                  </button>
                </div>
                <pre className="overflow-auto border border-outline-variant bg-surface-container-low p-3 font-mono text-[length:var(--text-body-sm)] text-on-surface">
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
