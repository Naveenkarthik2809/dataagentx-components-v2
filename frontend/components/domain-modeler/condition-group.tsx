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
    <div className="border-l-2 border-primary/30 pl-6 py-4">
      {/* Header: WHEN AND/OR description */}
      <div className="flex items-center gap-3 mb-4">
        <span className="text-sm font-medium text-on-surface-variant">
          When
        </span>
        <select
          value={conditionGroup.logicalOperator}
          onChange={(e) => handleOperatorChange(e.target.value)}
          className="bg-primary text-on-primary px-3 py-1 font-label text-[length:var(--text-label-sm)] font-medium rounded-full focus:outline-none"
          aria-label="Logical operator"
        >
          <option value="AND">AND</option>
          <option value="OR">OR</option>
        </select>
        <span className="text-sm font-medium text-on-surface-variant">
          all of the following conditions must be met
        </span>
      </div>

      {/* Condition rows with AND/OR separator */}
      <div className="flex flex-col gap-0">
        {conditionGroup.conditions.map((condition, index) => (
          <div key={condition.id}>
            {index > 0 && (
              <div className="flex items-center justify-center py-2">
                <div className="flex-1 border-t border-outline-variant/50" />
                <span className="px-4 text-xs text-on-surface-variant">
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
          className="flex items-center gap-1 text-primary text-sm font-medium hover:underline">
          <Icon name="add" size={16} />
          Add Condition
        </button>
        <span className="text-outline-variant">|</span>
        <button type="button"
          className="flex items-center gap-1 text-on-surface-variant text-sm font-medium hover:text-on-surface">
          <Icon name="playlist_add" size={16} />
          Add Group
        </button>
      </div>
    </div>
  );
}
