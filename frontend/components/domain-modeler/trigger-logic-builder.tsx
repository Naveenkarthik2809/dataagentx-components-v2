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
          <h3 className="font-headline text-[length:var(--text-title-md)] uppercase tracking-wider text-on-surface">
            Event Trigger Logic
          </h3>
        </div>
        <div className="flex gap-0">
          <button type="button" onClick={() => setTriggerViewMode("visual")}
            className={`px-4 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest border-2 ${
              triggerViewMode === "visual"
                ? "border-primary text-primary bg-surface-container-lowest"
                : "border-outline text-on-surface-variant"
            }`}>
            VISUAL BUILDER
          </button>
          <button type="button" onClick={() => setTriggerViewMode("json")}
            className={`px-4 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest border-2 border-l-0 ${
              triggerViewMode === "json"
                ? "border-primary text-primary bg-surface-container-lowest"
                : "border-outline text-on-surface-variant"
            }`}>
            JSON VIEW
          </button>
        </div>
      </div>

      <div className="bg-surface-container-lowest shadow-brutalist p-6">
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
