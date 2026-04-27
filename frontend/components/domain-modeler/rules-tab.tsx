"use client";

import type { DomainModel, DomainRule } from "@/lib/mock/generators";
import { mockId } from "@/lib/mock/generators/helpers";
import { useDomainModelerStore } from "@/stores/domain-modeler-store";
import { RuleBuilder } from "./rule-builder";
import { Icon } from "@/components/ui/icon";

interface RulesTabProps {
  model: DomainModel;
}

export function RulesTab({ model }: RulesTabProps) {
  const editingRule = useDomainModelerStore((s) => s.editingRule);
  const setEditingRule = useDomainModelerStore((s) => s.setEditingRule);
  const addRuleToModel = useDomainModelerStore((s) => s.addRuleToModel);
  const removeRuleFromModel = useDomainModelerStore((s) => s.removeRuleFromModel);

  const handleNewRule = () => {
    const newRule: DomainRule = {
      id: mockId("rule"),
      name: "New Rule",
      description: "",
      version: "1.0",
      conditionGroup: { id: mockId("cg"), logicalOperator: "AND", conditions: [] },
      failureMessage: "",
      priority: 5,
      timeoutSeconds: 30,
      dependencies: [],
    };
    addRuleToModel(model.id, newRule);
    setEditingRule(newRule);
  };

  return (
    <div className="flex gap-0 h-[600px]">
      <div className="w-72 border-r border-outline-variant overflow-y-auto">
        <div className="p-4">
          <button type="button" onClick={handleNewRule} className="w-full bg-primary text-on-primary py-2 font-label text-[length:var(--text-label-sm)] uppercase shadow-brutalist">
            + NEW RULE
          </button>
        </div>
        <div className="flex flex-col">
          {model.rules.map((rule) => {
            const isSelected = editingRule?.id === rule.id;
            return (
              <div key={rule.id} className={`p-4 border-b border-outline-variant/50 cursor-pointer flex items-start justify-between ${isSelected ? "border-l-4 border-l-primary bg-surface-container-low" : ""}`}>
                <div className="flex-1" onClick={() => setEditingRule(rule)}>
                  <span className="font-headline text-[length:var(--text-body-md)]">{rule.name}</span>
                  <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mt-1 line-clamp-1">{rule.description}</p>
                </div>
                <button type="button" onClick={() => removeRuleFromModel(model.id, rule.id)} className="ml-2 text-on-surface-variant hover:text-error shrink-0" aria-label="Delete rule">
                  <Icon name="close" size={16} />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {editingRule ? (
          <RuleBuilder key={editingRule.id} rule={editingRule} modelName={model.name} />
        ) : (
          <div className="flex items-center justify-center h-full text-on-surface-variant font-body text-[length:var(--text-body-md)]">
            Select a rule to edit or create a new one
          </div>
        )}
      </div>
    </div>
  );
}
