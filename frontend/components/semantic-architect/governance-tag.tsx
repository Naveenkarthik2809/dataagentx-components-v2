"use client";

import type { GovernanceTagType } from "@/lib/semantic-architect/types";

export interface GovernanceTagProps {
  tag: GovernanceTagType;
  active: boolean;
  onToggle: () => void;
}

export function GovernanceTag({ tag, active, onToggle }: GovernanceTagProps) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onToggle}
      className={`px-3 py-1 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
        active
          ? "bg-primary text-on-primary"
          : "bg-surface-container-high text-on-surface-variant"
      }`}
    >
      {tag}
    </button>
  );
}
