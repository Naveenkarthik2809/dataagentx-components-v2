"use client";

import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";
import { RuleBuilder } from "@/components/semantic-architect/rule-builder";
import { Icon } from "@/components/ui/icon";

export function StepRules() {
  const tables = useSemanticArchitectStore((s) => s.tables);
  const rules = useSemanticArchitectStore((s) => s.rules);
  const selectedRuleId = useSemanticArchitectStore((s) => s.selectedRuleId);
  const selectRule = useSemanticArchitectStore((s) => s.selectRule);
  const addRule = useSemanticArchitectStore((s) => s.addRule);

  const selectedTables = tables.filter((t) => t.selected);
  const firstTable = selectedTables[0]?.name ?? "table";
  const selectedRule = rules.find((r) => r.id === selectedRuleId);

  return (
    <div className="flex h-full min-h-0 flex-1 overflow-hidden">
      {/* Left panel — rule list */}
      <nav className="flex w-60 shrink-0 flex-col gap-1 overflow-auto border-r border-outline-variant bg-surface p-3">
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

        <button
          type="button"
          onClick={() => {
            addRule({
              name: "New Rule",
              status: "active",
              targetEntity: firstTable,
              condition: "IF column IS NULL",
              action: "RAISE VIOLATION",
              sqlExpression: `SELECT *\nFROM ${firstTable}\nWHERE column IS NULL;`,
            });
          }}
          disabled={selectedTables.length === 0}
          className="mt-2 inline-flex items-center gap-1 px-3 py-2 text-left text-[length:var(--text-body-sm)] text-primary transition-colors hover:bg-primary/5 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Icon name="add" size={16} />
          Add Rule
        </button>
        {selectedTables.length === 0 && (
          <p className="px-2 text-[length:var(--text-label-sm)] text-on-surface-variant">
            Select entities in Step 1 first
          </p>
        )}
      </nav>

      {/* Main area */}
      <div className="flex-1 overflow-auto p-4">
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
