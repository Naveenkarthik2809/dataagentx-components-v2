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
    <select
      value={selectedCodeLanguage}
      onChange={(e) =>
        setSelectedCodeLanguage(e.target.value as SupportedLanguage)
      }
      aria-label="Select code language"
      className="appearance-none px-2 py-1 md:px-2.5 md:py-1 border border-outline-variant bg-surface-container-lowest text-on-surface-variant font-label text-[10px] md:text-[length:var(--text-label-sm)] uppercase tracking-widest hover:text-on-surface hover:border-primary focus:border-primary focus:outline-none transition-colors cursor-pointer"
    >
      {LANGUAGE_OPTIONS.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}
