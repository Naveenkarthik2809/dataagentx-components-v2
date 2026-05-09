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
    return `${field.label} is required — add at least one column`;
  }
  return null;
}

export function ColumnDefinitionListField({ field, value, onChange }: FieldProps) {
  const [touched, setTouched] = useState(false);
  const columns = Array.isArray(value)
    ? (value as Array<{ name: string; type: string }>)
    : [];
  const error = touched ? validate(field, columns) : null;

  const handleBlur = useCallback(() => {
    setTouched(true);
  }, []);

  const addColumn = () => {
    setTouched(true);
    onChange([...columns, { name: "", type: "VARCHAR" }]);
  };

  const updateColumn = (index: number, key: "name" | "type", val: string) => {
    const updated = columns.map((col, i) =>
      i === index ? { ...col, [key]: val } : col,
    );
    onChange(updated);
  };

  const removeColumn = (index: number) => {
    setTouched(true);
    onChange(columns.filter((_, i) => i !== index));
  };

  return (
    <div onBlur={handleBlur}>
      <div
        className={`rounded border p-2 ${
          error ? "border-red-500" : "border-gray-300"
        }`}
      >
        <div className="space-y-2">
          {columns.map((col, index) => (
            <div key={index} className="flex items-center gap-2">
              <input
                type="text"
                value={col.name}
                onChange={(e) => updateColumn(index, "name", e.target.value)}
                placeholder="Column name"
                className="flex-1 rounded border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
              <input
                type="text"
                value={col.type}
                onChange={(e) => updateColumn(index, "type", e.target.value)}
                placeholder="Type"
                className="w-28 rounded border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
              <button
                type="button"
                onClick={() => removeColumn(index)}
                className="rounded p-1 text-gray-400 hover:bg-red-50 hover:text-red-500"
                aria-label="Remove column"
              >
                ✕
              </button>
            </div>
          ))}
          {columns.length === 0 && (
            <p className="text-xs text-gray-400 py-1">No columns defined</p>
          )}
        </div>
        <button
          type="button"
          onClick={addColumn}
          className="mt-2 text-sm text-blue-600 hover:text-blue-700"
        >
          + Add column
        </button>
      </div>
      {error && <p className="text-xs text-red-500 mt-1">{error}</p>}
    </div>
  );
}
