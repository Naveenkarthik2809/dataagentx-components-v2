"use client";

import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import type { SupportedLanguage } from "@/lib/pipeline-workspace/file-sync-types";

const LANGUAGE_OPTIONS: { value: SupportedLanguage; label: string }[] = [
  { value: "sql", label: "SQL" },
  { value: "python", label: "Python" },
  { value: "yaml", label: "YAML" },
  { value: "json", label: "JSON" },
  { value: "snowsql", label: "SnowSQL" },
];

export function LanguageSelector() {
  const selectedCodeLanguage = useWorkspaceStore(
    (s) => s.selectedCodeLanguage,
  );
  const setSelectedCodeLanguage = useWorkspaceStore(
    (s) => s.setSelectedCodeLanguage,
  );

  return (
    <div className="relative inline-block">
      <select
        value={selectedCodeLanguage}
        onChange={(e) =>
          setSelectedCodeLanguage(e.target.value as SupportedLanguage)
        }
        aria-label="Select code language"
        className="appearance-none pl-2 pr-6 py-1 md:pl-2.5 md:pr-7 md:py-1 border border-outline-variant bg-surface-container-lowest text-on-surface-variant font-label text-[10px] md:text-[length:var(--text-label-sm)] uppercase tracking-widest hover:text-on-surface hover:border-primary focus:border-primary focus:outline-none transition-colors cursor-pointer"
      >
        {LANGUAGE_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      <svg
        className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 text-on-surface-variant"
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 20 20"
        fill="currentColor"
        aria-hidden="true"
      >
        <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" />
      </svg>
    </div>
  );
}
