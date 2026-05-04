"use client";

import { Icon } from "@/components/ui/icon";
import type { Agent } from "@/lib/mock/generators/agents";

interface AgentCardProps {
  agent: Agent;
  onOpen: () => void;
  onDelete: () => void;
}

const statusColorMap: Record<string, string> = {
  active: "bg-tertiary text-on-primary",
  inactive: "bg-surface-container-high text-on-surface",
  error: "bg-error text-on-primary",
};

export function AgentCard({ agent, onOpen, onDelete }: AgentCardProps) {
  return (
    <article className="bg-surface-container-lowest border border-outline-variant shadow-sm p-4 flex flex-col">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-9 h-9 bg-surface-container-low flex items-center justify-center shrink-0 border border-outline-variant/15">
          <Icon name="smart_toy" size={20} className="text-primary" filled />
        </div>
        <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface tracking-tight truncate flex-1 min-w-0">
          {agent.name}
        </h3>
        <span
          className={`px-2 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider shrink-0 truncate ${statusColorMap[agent.status] ?? ""}`}
        >
          {agent.status}
        </span>
        <button type="button" onClick={onOpen} className="text-on-surface-variant hover:text-primary p-0.5 shrink-0 transition-colors" aria-label="View">
          <Icon name="open_in_new" size={14} />
        </button>
      </div>

      <p className="font-body text-xs text-on-surface-variant mb-4 line-clamp-2">
        {agent.description}
      </p>

      <span className="px-2 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant self-start mb-3 truncate">
        {agent.modelName}
      </span>

      <div className="flex items-center justify-between border-t border-outline-variant/15 pt-3 mt-auto">
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
          {agent.totalRuns} runs · {agent.successRate}%
        </span>
      </div>
    </article>
  );
}
