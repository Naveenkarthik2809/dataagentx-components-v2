"use client";

import type { ConfigField } from "@/lib/pipeline-workspace/types";

interface FieldProps {
  field: ConfigField;
  value: unknown;
  onChange: (value: unknown) => void;
}

export function BooleanField({ field, value, onChange }: FieldProps) {
  const checked = typeof value === "boolean" ? value : false;

  return (
    <div>
      <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
        />
        {field.description ?? "Enabled"}
      </label>
    </div>
  );
}
