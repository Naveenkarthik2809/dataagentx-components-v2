"use client";

import { Icon } from "@/components/ui/icon";
import type { Condition, ConditionOperator } from "@/lib/mock/generators";

const OPERATOR_OPTIONS: { value: ConditionOperator; label: string }[] = [
  { value: "equals", label: "EQUALS" },
  { value: "not_equals", label: "NOT EQUALS" },
  { value: "greater_than", label: "is greater than" },
  { value: "less_than", label: "is less than" },
  { value: "contains", label: "CONTAINS" },
  { value: "starts_with", label: "STARTS WITH" },
  { value: "ends_with", label: "ENDS WITH" },
  { value: "in", label: "IN" },
  { value: "not_in", label: "NOT IN" },
  { value: "is_null", label: "IS NULL" },
  { value: "is_not_null", label: "IS NOT NULL" },
];

interface ConditionRowProps {
  condition: Condition;
  onChange: (updated: Condition) => void;
  onRemove: () => void;
  prefix?: string;
}

export function ConditionRow({ condition, onChange, onRemove, prefix }: ConditionRowProps) {
  return (
    <div className="flex items-center gap-3">
      {prefix && (
        <span className="font-label text-[length:var(--text-label-sm)] uppercase text-on-surface-variant w-6 shrink-0 text-center">
          {prefix}
        </span>
      )}
      <div className="flex items-center gap-2 flex-1 bg-surface-container-lowest border border-outline-variant p-2">
        <Icon name="data_object" size={16} className="text-on-surface-variant shrink-0" />
        <input
          type="text"
          value={condition.field}
          onChange={(e) => onChange({ ...condition, field: e.target.value })}
          placeholder="field_name"
          className="flex-1 bg-transparent font-body text-[length:var(--text-body-md)] text-on-surface focus:outline-none min-w-0"
          aria-label="Condition field"
        />
      </div>
      <select
        value={condition.operator}
        onChange={(e) => onChange({ ...condition, operator: e.target.value as ConditionOperator })}
        className="bg-surface-container-lowest border border-outline-variant px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:outline-none focus:border-primary"
        aria-label="Condition operator"
      >
        {OPERATOR_OPTIONS.map((op) => (
          <option key={op.value} value={op.value}>{op.label}</option>
        ))}
      </select>
      <input
        type="text"
        value={condition.value}
        onChange={(e) => onChange({ ...condition, value: e.target.value })}
        placeholder="value"
        className="flex-1 bg-surface-container-lowest border border-outline-variant px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:outline-none focus:border-primary min-w-0"
        aria-label="Condition value"
      />
      <button type="button" onClick={onRemove} className="text-on-surface-variant hover:text-error p-1 shrink-0" aria-label="Remove condition">
        <Icon name="close" size={18} />
      </button>
    </div>
  );
}
