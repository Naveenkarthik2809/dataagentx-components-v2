"use client";

import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";
import { RuleBuilder } from "@/components/semantic-architect/rule-builder";
import { Icon } from "@/components/ui/icon";

export function StepRules() {
  const rules = useSemanticArchitectStore((s) => s.rules);
  const selectedRuleId = useSemanticArchitectStore((s) => s.selectedRuleId);
  const selectRule = useSemanticArchitectStore((s) => s.selectRule);

  const selectedRule = rules.find((r) => r.id === selectedRuleId);

  return (
    <div className="flex h-full min-h-0 flex-1 overflow-hidden">
      {/* Left panel — rule list */}
      <nav className="flex w-64 shrink-0 flex-col gap-1 overflow-auto border-r border-outline-variant bg-surface p-3">
        {rules.map((rule) => {
          const isActive = rule.status === "active";
          const isFailing = rule.status === "failing";
          const isSelected = rule.id === selectedRuleId;

          return (
            <button
              key={rule.id}
              type="button"
              onClick={() => selectRule(rule.id)}
              className={`flex items-center gap-2 px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                isSelected ? "bg-surface-container-low" : "bg-surface"
              } ${
                isFailing
                  ? "border-l-2 border-error"
                  : isActive
                    ? "border-l-2 border-tertiary"
                    : "border-l-2 border-transparent"
              }`}
            >
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  isFailing ? "bg-error" : "bg-tertiary"
                }`}
                aria-hidden="true"
              />
              <span className="text-[length:var(--text-body-sm)] text-on-surface">
                {rule.name}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Main area */}
      <div className="flex-1 overflow-auto p-6">
        {selectedRule ? (
          <RuleBuilder rule={selectedRule} />
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 py-16 text-on-surface-variant">
            <Icon name="rule" size={48} />
            <p>Select a rule to configure</p>
          </div>
        )}
      </div>
    </div>
  );
}
