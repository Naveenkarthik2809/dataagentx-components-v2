"use client";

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

  const conditionChips = rule.condition.split(" ");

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
          <SqlDisplay code={rule.sqlExpression} className="p-2" />
        )}

        {ruleActiveTab === "ai" && (
          <div className="flex flex-col items-center justify-center gap-3 py-12 text-on-surface-variant">
            <Icon name="smart_toy" size={48} />
            <p>AI-assisted rule generation coming soon</p>
          </div>
        )}
      </div>
    </div>
  );
}
