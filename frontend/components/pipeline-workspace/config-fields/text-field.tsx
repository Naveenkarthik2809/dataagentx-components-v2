"use client";

import { useState, useCallback } from "react";
import type { ConfigField } from "@/lib/pipeline-workspace/types";

interface FieldProps {
  field: ConfigField;
  value: unknown;
  onChange: (value: unknown) => void;
}

function validate(field: ConfigField, value: unknown): string | null {
  const str = typeof value === "string" ? value : "";
  const { validation } = field;
  if (!validation) return null;

  if (validation.required && str.trim().length === 0) {
    return `${field.label} is required`;
  }
  if (validation.minLength != null && str.length > 0 && str.length < validation.minLength) {
    return `Minimum ${validation.minLength} characters required`;
  }
  if (validation.maxLength != null && str.length > validation.maxLength) {
    return `Maximum ${validation.maxLength} characters allowed`;
  }
  if (validation.pattern && str.length > 0) {
    const regex = new RegExp(validation.pattern);
    if (!regex.test(str)) {
      return `Value does not match the required pattern`;
    }
  }
  return null;
}

export function TextField({ field, value, onChange }: FieldProps) {
  const [touched, setTouched] = useState(false);
  const strValue = typeof value === "string" ? value : "";
  const error = touched ? validate(field, strValue) : null;

  const handleBlur = useCallback(() => {
    setTouched(true);
  }, []);

  return (
    <div>
      <input
        type="text"
        value={strValue}
        onChange={(e) => onChange(e.target.value)}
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
