"use client";

import type { ConditionGroup, Condition } from "@/lib/mock/generators";
import { mockId } from "@/lib/mock/generators/helpers";
import { ConditionRow } from "./condition-row";
import { Icon } from "@/components/ui/icon";

interface ConditionGroupComponentProps {
  conditionGroup: ConditionGroup;
  onChange: (updated: ConditionGroup) => void;
}

export function ConditionGroupComponent({ conditionGroup, onChange }: ConditionGroupComponentProps) {
  const handleOperatorChange = (value: string) => {
    onChange({ ...conditionGroup, logicalOperator: value as "AND" | "OR" });
  };

  const handleConditionChange = (updated: Condition) => {
    onChange({ ...conditionGroup, conditions: conditionGroup.conditions.map((c) => c.id === updated.id ? updated : c) });
  };

  const handleConditionRemove = (id: string) => {
    onChange({ ...conditionGroup, conditions: conditionGroup.conditions.filter((c) => c.id !== id) });
  };

  const handleAddCondition = () => {
    onChange({
      ...conditionGroup,
      conditions: [...conditionGroup.conditions, { id: mockId("cond"), field: "", operator: "equals", value: "" }],
    });
  };

  return (
    <div className="border-l-4 border-primary pl-6 py-4">
      {/* Header: WHEN AND/OR description */}
      <div className="flex items-center gap-3 mb-4">
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
          WHEN
        </span>
        <select
          value={conditionGroup.logicalOperator}
          onChange={(e) => handleOperatorChange(e.target.value)}
          className="bg-primary text-on-primary px-3 py-1 font-label text-[length:var(--text-label-sm)] uppercase font-bold focus:outline-none"
          aria-label="Logical operator"
        >
          <option value="AND">AND</option>
          <option value="OR">OR</option>
        </select>
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
          ALL OF THE FOLLOWING CONDITIONS MUST BE MET
        </span>
      </div>

      {/* Condition rows with AND/OR separator */}
      <div className="flex flex-col gap-0">
        {conditionGroup.conditions.map((condition, index) => (
          <div key={condition.id}>
            {index > 0 && (
              <div className="flex items-center justify-center py-2">
                <div className="flex-1 border-t border-outline-variant/50" />
                <span className="px-4 font-label text-[length:var(--text-label-sm)] uppercase text-on-surface-variant">
                  {conditionGroup.logicalOperator}
                </span>
                <div className="flex-1 border-t border-outline-variant/50" />
              </div>
            )}
            <ConditionRow
              condition={condition}
              onChange={handleConditionChange}
              onRemove={() => handleConditionRemove(condition.id)}
              prefix={index === 0 ? "IF" : undefined}
            />
          </div>
        ))}
      </div>

      {/* Action buttons */}
      <div className="flex items-center gap-4 mt-4">
        <button type="button" onClick={handleAddCondition}
          className="flex items-center gap-1 text-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest hover:underline">
          <Icon name="add" size={16} />
          ADD CONDITION
        </button>
        <span className="text-outline-variant">|</span>
        <button type="button"
          className="flex items-center gap-1 text-on-surface-variant font-label text-[length:var(--text-label-sm)] uppercase tracking-widest hover:text-on-surface">
          <Icon name="playlist_add" size={16} />
          ADD GROUP
        </button>
      </div>
    </div>
  );
}
