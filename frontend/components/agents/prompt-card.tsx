"use client";

import { Icon } from "@/components/ui/icon";
import type { Prompt } from "@/lib/mock/generators/agents";

interface PromptCardProps {
  prompt: Prompt;
  onOpen: () => void;
  onDelete: () => void;
}

export function PromptCard({ prompt, onOpen, onDelete }: PromptCardProps) {
  return (
    <article className="bg-surface-container-lowest border border-transparent rounded-lg shadow-card hover:shadow-lg transition-all p-4 flex flex-col">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-9 h-9 bg-surface-container-low flex items-center justify-center shrink-0 rounded-lg border border-transparent">
          <Icon name="description" size={20} className="text-primary" filled />
        </div>
        <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface tracking-tight truncate flex-1 min-w-0">
          {prompt.name}
        </h3>
        <button type="button" onClick={onOpen} className="text-on-surface-variant hover:text-primary p-0.5 shrink-0 transition-colors" aria-label="View">
          <Icon name="open_in_new" size={14} />
        </button>
      </div>

      <p className="font-body text-xs text-on-surface-variant mb-3 line-clamp-2">
        {prompt.template}
      </p>

      <div className="flex flex-wrap gap-1 mb-3 flex-1">
        {prompt.variables.map((v) => (
          <span key={v} className="px-1.5 py-0.5 bg-surface-container-high font-mono text-[10px] text-on-surface-variant">
            {`{{${v}}}`}
          </span>
        ))}
      </div>

      <div className="flex items-center justify-between border-t border-outline-variant/15 pt-3 mt-auto">
        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          v{prompt.version} · {new Date(prompt.createdAt).toLocaleDateString()}
        </span>
      </div>
    </article>
  );
}
