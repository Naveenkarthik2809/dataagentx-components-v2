"use client";

import { Icon } from "@/components/ui/icon";
import type { Agent } from "@/lib/mock/generators/agents";

interface AgentCardProps {
  agent: Agent;
  onOpen: () => void;
  onDelete: () => void;
}

const statusColorMap: Record<string, string> = {
  active: "bg-[#34c759]/10 text-[#34c759]",
  inactive: "bg-surface-container-low text-on-surface-variant",
  error: "bg-error/10 text-error",
};

export function AgentCard({ agent, onOpen, onDelete }: AgentCardProps) {
  return (
    <article className="bg-surface-container-lowest border border-transparent rounded-lg shadow-card hover:shadow-lg transition-all p-4 flex flex-col">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-9 h-9 bg-surface-container-low flex items-center justify-center shrink-0 rounded-lg border border-transparent">
          <Icon name="smart_toy" size={20} className="text-primary" filled />
        </div>
        <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface tracking-tight truncate flex-1 min-w-0">
          {agent.name}
        </h3>
        <button type="button" onClick={onOpen} className="text-on-surface-variant hover:text-primary p-0.5 shrink-0 transition-colors" aria-label="View">
          <Icon name="open_in_new" size={14} />
        </button>
      </div>

      <p className="font-body text-xs text-on-surface-variant mb-4 line-clamp-2">
        {agent.description}
      </p>

      <span className="text-xs font-medium rounded-full px-3 py-1 bg-surface-container-low text-on-surface-variant self-start mb-3 truncate">
        {agent.modelName}
      </span>

      <div className="flex items-center justify-between border-t border-outline-variant/15 pt-3 mt-auto">
        <span className="text-xs font-medium text-on-surface-variant">
          {agent.totalRuns} runs · {agent.successRate}%
        </span>
        <span
          className={`text-xs font-medium rounded-full px-3 py-1 shrink-0 ${statusColorMap[agent.status] ?? ""}`}
        >
          {agent.status}
        </span>
      </div>
    </article>
  );
}
