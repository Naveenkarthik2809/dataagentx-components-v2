"use client";

import type { JoinType } from "@/lib/semantic-architect/types";

const JOIN_OPTIONS: { value: JoinType; label: string }[] = [
  { value: "left", label: "Left" },
  { value: "inner", label: "Inner" },
  { value: "right", label: "Right" },
];

export interface JoinTypeToggleProps {
  value: JoinType;
  onChange: (type: JoinType) => void;
}

export function JoinTypeToggle({ value, onChange }: JoinTypeToggleProps) {
  return (
    <div className="inline-flex" role="group" aria-label="Join type">
      {JOIN_OPTIONS.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            className={`px-4 py-2 text-sm rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              active
                ? "bg-primary/10 text-primary font-medium"
                : "text-on-surface-variant"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
