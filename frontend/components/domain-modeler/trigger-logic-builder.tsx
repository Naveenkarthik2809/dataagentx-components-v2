"use client";

import { Icon } from "@/components/ui/icon";
import type { ConditionGroup } from "@/lib/mock/generators";
import { useDomainModelerStore } from "@/stores/domain-modeler-store";
import { ConditionGroupComponent } from "./condition-group";

interface TriggerLogicBuilderProps {
  conditionGroup: ConditionGroup;
  onChange: (updated: ConditionGroup) => void;
}

export function TriggerLogicBuilder({ conditionGroup, onChange }: TriggerLogicBuilderProps) {
  const triggerViewMode = useDomainModelerStore((s) => s.triggerViewMode);
  const setTriggerViewMode = useDomainModelerStore((s) => s.setTriggerViewMode);

  return (
    <div className="mt-8">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Icon name="account_tree" size={20} className="text-primary" />
          <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface">
            Event Trigger Logic
          </h3>
        </div>
        <div className="flex gap-1">
          <button type="button" onClick={() => setTriggerViewMode("visual")}
            className={`px-3 py-1 text-sm rounded-full transition-colors ${
              triggerViewMode === "visual"
                ? "bg-primary/10 text-primary font-medium"
                : "text-on-surface-variant"
            }`}>
            Visual Builder
          </button>
          <button type="button" onClick={() => setTriggerViewMode("json")}
            className={`px-3 py-1 text-sm rounded-full transition-colors ${
              triggerViewMode === "json"
                ? "bg-primary/10 text-primary font-medium"
                : "text-on-surface-variant"
            }`}>
            JSON View
          </button>
        </div>
      </div>

      <div className="bg-surface-container-lowest rounded-lg shadow-card p-6">
        {triggerViewMode === "visual" ? (
          <ConditionGroupComponent conditionGroup={conditionGroup} onChange={onChange} />
        ) : (
          <pre className="font-mono text-[length:var(--text-body-sm)] text-on-surface overflow-auto">
            {JSON.stringify(conditionGroup, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
}
