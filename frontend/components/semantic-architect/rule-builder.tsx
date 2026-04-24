"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { SqlDisplay } from "@/components/semantic-architect/sql-display";
import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";
import type { ValidationRule } from "@/lib/semantic-architect/types";

const TABS = [
  { key: "visual" as const, label: "Visual Picker" },
  { key: "sql" as const, label: "SQL Editor" },
  { key: "ai" as const, label: "AI Assistant" },
];

export interface RuleBuilderProps {
  rule: ValidationRule;
}

export function RuleBuilder({ rule }: RuleBuilderProps) {
  const ruleActiveTab = useSemanticArchitectStore((s) => s.ruleActiveTab);
  const setRuleActiveTab = useSemanticArchitectStore((s) => s.setRuleActiveTab);
  const updateRuleSqlExpression = useSemanticArchitectStore((s) => s.updateRuleSqlExpression);

  const [aiPrompt, setAiPrompt] = useState("");
  const [aiResponse, setAiResponse] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const conditionChips = rule.condition.split(" ");

  const handleAiGenerate = () => {
    if (!aiPrompt.trim()) return;
    setAiLoading(true);
    setAiResponse(null);
    // Simulate AI response
    setTimeout(() => {
      setAiResponse(
        `-- AI Generated Rule for: ${aiPrompt}\nSELECT *\nFROM ${rule.targetEntity}\nWHERE /* condition based on: ${aiPrompt} */;`,
      );
      setAiLoading(false);
    }, 1500);
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Tabs */}
      <div className="flex gap-1" role="tablist" aria-label="Rule builder tabs">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={ruleActiveTab === tab.key}
            onClick={() => setRuleActiveTab(tab.key)}
            className={`px-4 py-2 font-label text-[length:var(--text-label-sm)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              ruleActiveTab === tab.key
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
        {ruleActiveTab === "visual" && (
          <div className="flex flex-col gap-4">
            {/* Target Entity */}
            <div className="flex flex-col gap-1">
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                Target Entity
              </span>
              <span className="inline-flex w-fit items-center gap-2 border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface">
                <Icon name="table_chart" size={16} className="text-primary" />
                {rule.targetEntity}
              </span>
            </div>

            {/* IF condition chips */}
            <div className="flex flex-col gap-1">
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                IF
              </span>
              <div className="flex flex-wrap gap-1">
                {conditionChips.map((chip, i) => (
                  <span
                    key={i}
                    className="bg-surface-container-high px-2 py-1 text-[length:var(--text-body-sm)] text-on-surface"
                  >
                    {chip}
                  </span>
                ))}
              </div>
            </div>

            {/* THEN action */}
            <div className="flex flex-col gap-1">
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                THEN
              </span>
              <span className="inline-flex w-fit bg-error/10 px-3 py-1 font-label text-[length:var(--text-label-sm)] text-error">
                RAISE VIOLATION
              </span>
            </div>
          </div>
        )}

        {ruleActiveTab === "sql" && (
          <div className="flex flex-col gap-2">
            <textarea
              value={rule.sqlExpression}
              onChange={(e) => updateRuleSqlExpression(rule.id, e.target.value)}
              spellCheck={false}
              className="min-h-[200px] w-full resize-y border border-outline-variant bg-surface-container-low p-4 font-mono text-[length:var(--text-body-sm)] text-on-surface focus:border-primary focus:outline-none"
              aria-label="SQL expression editor"
            />
          </div>
        )}

        {ruleActiveTab === "ai" && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <label
                htmlFor="ai-prompt"
                className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant"
              >
                Describe the rule you want to generate
              </label>
              <div className="flex gap-2">
                <input
                  id="ai-prompt"
                  type="text"
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleAiGenerate()}
                  placeholder="e.g. Find all orders with negative amounts..."
                  className="flex-1 border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAiGenerate}
                  disabled={aiLoading || !aiPrompt.trim()}
                  className="inline-flex items-center gap-2 bg-primary px-4 py-2 font-label text-[length:var(--text-label-sm)] text-on-primary transition-opacity disabled:opacity-50"
                >
                  <Icon name="smart_toy" size={16} />
                  {aiLoading ? "Generating..." : "Generate"}
                </button>
              </div>
            </div>

            {aiLoading && (
              <div className="flex items-center gap-2 py-4 text-on-surface-variant">
                <Icon name="hourglass_empty" size={20} className="animate-spin" />
                <span>Generating rule with AI...</span>
              </div>
            )}

            {aiResponse && !aiLoading && (
              <div className="flex flex-col gap-2">
                <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                  Generated SQL
                </span>
                <SqlDisplay code={aiResponse} className="p-2" />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      updateRuleSqlExpression(rule.id, aiResponse);
                      setRuleActiveTab("sql");
                    }}
                    className="inline-flex items-center gap-1 bg-primary px-4 py-2 font-label text-[length:var(--text-label-sm)] text-on-primary"
                  >
                    <Icon name="check" size={16} />
                    Apply to Rule
                  </button>
                  <button
                    type="button"
                    onClick={() => setAiResponse(null)}
                    className="border border-outline-variant bg-surface px-4 py-2 font-label text-[length:var(--text-label-sm)] text-on-surface"
                  >
                    Discard
                  </button>
                </div>
              </div>
            )}

            {!aiResponse && !aiLoading && (
              <div className="flex flex-col items-center justify-center gap-3 py-8 text-on-surface-variant">
                <Icon name="smart_toy" size={48} />
                <p>Enter a description above and click Generate</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
