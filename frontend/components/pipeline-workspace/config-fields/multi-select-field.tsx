"use client";

import { useState, useCallback } from "react";
import type { ConfigField } from "@/lib/pipeline-workspace/types";

interface FieldProps {
  field: ConfigField;
  value: unknown;
  onChange: (value: unknown) => void;
}

function validate(field: ConfigField, value: unknown): string | null {
  const { validation } = field;
  if (!validation) return null;

  const arr = Array.isArray(value) ? value : [];
  if (validation.required && arr.length === 0) {
    return `${field.label} is required — select at least one option`;
  }
  return null;
}

export function MultiSelectField({ field, value, onChange }: FieldProps) {
  const [touched, setTouched] = useState(false);
  const selected = Array.isArray(value) ? (value as string[]) : [];
  const error = touched ? validate(field, selected) : null;

  const handleBlur = useCallback(() => {
    setTouched(true);
  }, []);

  const toggleOption = (optValue: string) => {
    setTouched(true);
    if (selected.includes(optValue)) {
      onChange(selected.filter((v) => v !== optValue));
    } else {
      onChange([...selected, optValue]);
    }
  };

  return (
    <div onBlur={handleBlur}>
      <div
        className={`rounded border p-2 ${
          error ? "border-red-500" : "border-gray-300"
        }`}
      >
        <div className="space-y-1">
          {field.options?.map((opt) => (
            <label
              key={opt.value}
              className="flex items-center gap-2 rounded px-2 py-1 text-sm text-gray-700 hover:bg-gray-50 cursor-pointer"
            >
              <input
                type="checkbox"
                checked={selected.includes(opt.value)}
                onChange={() => toggleOption(opt.value)}
                className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              {opt.label}
            </label>
          ))}
        </div>
      </div>
      {error && <p className="text-xs text-red-500 mt-1">{error}</p>}
    </div>
  );
}
