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

  if (validation.required && (value === null || value === undefined || value === "")) {
    return `${field.label} is required`;
  }
  return null;
}

export function NumberField({ field, value, onChange }: FieldProps) {
  const [touched, setTouched] = useState(false);
  const numValue = typeof value === "number" ? value : "";
  const error = touched ? validate(field, value) : null;

  const handleBlur = useCallback(() => {
    setTouched(true);
  }, []);

  return (
    <div>
      <input
        type="number"
        value={numValue}
        onChange={(e) => {
          const parsed = e.target.value === "" ? "" : Number(e.target.value);
          onChange(parsed);
        }}
        onBlur={handleBlur}
        placeholder={field.description ?? field.label}
        className={`w-full rounded border px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-1 ${
          error
            ? "border-red-500 focus:ring-red-500"
            : "border-gray-300 focus:border-blue-500 focus:ring-blue-500"
        }`}
      />
      {error && <p className="text-xs text-red-500 mt-1">{error}</p>}
    </div>
  );
}
