"use client";

import { useState, useMemo } from "react";
import { Icon } from "@/components/ui/icon";
import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";

const EDITOR_TABS = [
  { key: "visual" as const, label: "Visual Picker", icon: "tune" },
  { key: "sql" as const, label: "SQL Editor", icon: "code" },
  { key: "ai" as const, label: "AI Assistant", icon: "auto_awesome" },
];

export function StepSecurity() {
  const tables = useSemanticArchitectStore((s) => s.tables);
  const rlsRules = useSemanticArchitectStore((s) => s.rlsRules);
  const addRlsRule = useSemanticArchitectStore((s) => s.addRlsRule);
  const removeRlsRule = useSemanticArchitectStore((s) => s.removeRlsRule);
  const updateRlsRule = useSemanticArchitectStore((s) => s.updateRlsRule);

  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(
    rlsRules[0]?.id ?? null,
  );
  const [activeTab, setActiveTab] = useState<"visual" | "sql" | "ai">("visual");
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiResponse, setAiResponse] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const selectedTables = useMemo(() => tables.filter((t) => t.selected), [tables]);
  const firstTable = selectedTables[0]?.name ?? "table";
  const selectedRule = rlsRules.find((r) => r.id === selectedRuleId);

  const handleAdd = () => {
    const newRule = {
      name: "New RLS Rule",
      entity: firstTable,
      condition: "column = CURRENT_USER()",
      role: "Analyst",
    };
    addRlsRule(newRule);
    // Select the newly added rule (it'll be last)
    setTimeout(() => {
      const store = useSemanticArchitectStore.getState();
      const last = store.rlsRules[store.rlsRules.length - 1];
      if (last) setSelectedRuleId(last.id);
    }, 0);
  };

  const handleAiGenerate = () => {
    if (!aiPrompt.trim() || !selectedRule) return;
    setAiLoading(true);
    setAiResponse(null);
    setTimeout(() => {
      setAiResponse(
        `-- AI Generated RLS condition for: ${aiPrompt}\n${selectedRule.entity}.${selectedRule.role.toLowerCase()}_id = CURRENT_USER_ID()\n-- AND /* condition based on: ${aiPrompt} */`,
      );
      setAiLoading(false);
    }, 1200);
  };

  return (
    <div className="flex h-full min-h-0 flex-1 overflow-hidden">
      {/* Left panel — RLS rule list */}
      <nav className="flex w-60 shrink-0 flex-col bg-surface-container-low">
        {/* Add button */}
        <div className="border-b border-outline-variant p-3">
          <button
            type="button"
            onClick={handleAdd}
            disabled={selectedTables.length === 0}
            className="flex w-full items-center gap-1.5 border border-outline-variant px-3 py-1.5 rounded-lg font-label text-[length:var(--text-label-sm)] text-on-surface transition-colors hover:bg-surface-container-low disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Icon name="add" size={16} />
            Add Rule
          </button>
          {selectedTables.length === 0 && (
            <p className="mt-1 text-[length:var(--text-label-sm)] text-on-surface-variant">
              Select entities in Step 1 first
            </p>
          )}
        </div>

        {/* Rule list */}
        <div className="flex flex-1 flex-col gap-0.5 overflow-auto p-2">
          {rlsRules.length === 0 && (
            <p className="px-3 py-2 text-[length:var(--text-body-sm)] text-on-surface-variant">
              No RLS rules defined.
            </p>
          )}
          {rlsRules.map((rule) => {
            const isSelected = rule.id === selectedRuleId;
            return (
              <div
                key={rule.id}
                className={`group flex items-center justify-between gap-1 px-3 py-2 transition-colors ${
                  isSelected
                    ? "border-l-2 border-primary bg-surface-container-low"
                    : "border-l-2 border-transparent hover:bg-surface-container-low"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedRuleId(isSelected ? null : rule.id)}
                  className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-left"
                >
                  <span className={`truncate text-[length:var(--text-body-sm)] ${isSelected ? "font-label text-on-surface" : "text-on-surface-variant"}`}>
                    {rule.name}
                  </span>
                  <span className="truncate font-mono text-[10px] text-on-surface-variant">
                    {rule.entity}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    removeRlsRule(rule.id);
                    if (selectedRuleId === rule.id) setSelectedRuleId(null);
                  }}
                  className="shrink-0 p-0.5 text-error opacity-0 transition-opacity hover:bg-error/10 group-hover:opacity-100"
                  aria-label={`Remove ${rule.name}`}
                >
                  <Icon name="delete" size={15} />
                </button>
              </div>
            );
          })}
        </div>
      </nav>

      {/* Right panel — rule editor */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {selectedRule ? (
          <>
            {/* Editor tabs */}
            <div className="flex shrink-0 gap-1 px-4 py-2">
              {EDITOR_TABS.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 text-sm rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                    activeTab === tab.key
                      ? "bg-primary/10 text-primary font-medium"
                      : "text-on-surface-variant hover:text-on-surface"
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
                <div className="flex flex-col gap-4">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">Rule Name</span>
                    <input
                      type="text"
                      value={selectedRule.name}
                      onChange={(e) => updateRlsRule(selectedRule.id, { name: e.target.value })}
                      className="border border-outline-variant bg-surface-container-lowest px-3 py-2 rounded-lg text-on-surface focus:border-primary focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">Target Entity</span>
                    <select
                      value={selectedRule.entity}
                      onChange={(e) => updateRlsRule(selectedRule.id, { entity: e.target.value })}
                      className="border border-outline-variant bg-surface-container-lowest px-3 py-2 rounded-lg text-on-surface focus:border-primary focus:outline-none"
                    >
                      {selectedTables.map((t) => (
                        <option key={t.id} value={t.name}>{t.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">Role</span>
                    <input
                      type="text"
                      value={selectedRule.role}
                      onChange={(e) => updateRlsRule(selectedRule.id, { role: e.target.value })}
                      className="border border-outline-variant bg-surface-container-lowest px-3 py-2 rounded-lg text-on-surface focus:border-primary focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">Condition Preview</span>
                    <div className="border border-outline-variant bg-surface-container-low p-3 rounded-lg font-mono text-[length:var(--text-body-sm)] text-on-surface">
                      {selectedRule.condition || <span className="text-on-surface-variant">No condition set — use SQL Editor tab</span>}
                    </div>
                  </label>
                </div>
              )}

              {/* ── SQL Editor ── */}
              {activeTab === "sql" && (
                <div className="flex flex-col gap-3">
                  <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">SQL WHERE Condition</span>
                  <textarea
                    value={selectedRule.condition}
                    onChange={(e) => updateRlsRule(selectedRule.id, { condition: e.target.value })}
                    spellCheck={false}
                    rows={8}
                    className="w-full resize-y border border-outline-variant bg-surface-container-low p-3 rounded-lg font-mono text-[length:var(--text-body-sm)] text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>
              )}

              {/* ── AI Assistant ── */}
              {activeTab === "ai" && (
                <div className="flex flex-col gap-3">
                  <div className="flex items-center gap-2">
                    <Icon name="auto_awesome" size={16} className="text-primary" />
                    <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">Describe the access rule</span>
                  </div>
                  <textarea
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    placeholder="e.g. Only allow analysts to see records from their own region"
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
                    {aiLoading ? "Generating…" : "Generate Condition"}
                  </button>
                  {aiResponse && (
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">Generated Condition</span>
                        <button
                          type="button"
                          onClick={() => updateRlsRule(selectedRule.id, { condition: aiResponse })}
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
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-on-surface-variant">
            <Icon name="lock" size={40} />
            <p className="text-[length:var(--text-body-sm)]">Select a rule or add a new one</p>
          </div>
        )}
      </div>
    </div>
  );
}
