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

  const str = typeof value === "string" ? value : "";
  if (validation.required && str.length === 0) {
    return `${field.label} is required`;
  }
  return null;
}

export function SelectField({ field, value, onChange }: FieldProps) {
  const [touched, setTouched] = useState(false);
  const strValue = typeof value === "string" ? value : "";
  const error = touched ? validate(field, strValue) : null;

  const handleBlur = useCallback(() => {
    setTouched(true);
  }, []);

  return (
    <div>
      <select
        value={strValue}
        onChange={(e) => onChange(e.target.value)}
        onBlur={handleBlur}
        className={`w-full rounded border bg-white px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-1 ${
          error
            ? "border-red-500 focus:ring-red-500"
            : "border-gray-300 focus:border-blue-500 focus:ring-blue-500"
        }`}
      >
        <option value="">Select {field.label}...</option>
        {field.options?.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {error && <p className="text-xs text-red-500 mt-1">{error}</p>}
    </div>
  );
}
