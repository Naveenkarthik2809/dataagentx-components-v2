"use client";

import { Icon } from "@/components/ui/icon";
import type { AgentRun } from "@/lib/mock/generators/agents";

interface AgentRunCardProps {
  run: AgentRun;
  onOpen: () => void;
  onDelete: () => void;
}

const statusColorMap: Record<string, string> = {
  success: "bg-tertiary text-on-primary",
  failed: "bg-error text-on-primary",
  running: "bg-primary text-on-primary",
};

export function AgentRunCard({ run, onOpen, onDelete }: AgentRunCardProps) {
  return (
    <article className="bg-surface-container-lowest border border-outline-variant shadow-sm p-4 flex flex-col">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-9 h-9 bg-surface-container-low flex items-center justify-center shrink-0 border border-outline-variant/15">
          <Icon name="play_circle" size={20} className="text-primary" filled />
        </div>
        <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface tracking-tight truncate flex-1 min-w-0">
          {run.agentName}
        </h3>
        <button type="button" onClick={onOpen} className="text-on-surface-variant hover:text-primary p-0.5 shrink-0 transition-colors" aria-label="View">
          <Icon name="open_in_new" size={14} />
        </button>
      </div>

      <p className="font-body text-xs text-on-surface-variant mb-3 flex-1">
        Duration: {run.duration} · {run.tokensUsed.toLocaleString()} tokens
      </p>

      <div className="flex items-center justify-between border-t border-outline-variant/15 pt-3 mt-auto">
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
          {new Date(run.timestamp).toLocaleDateString()}
        </span>
        <span className={`px-2 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider shrink-0 ${statusColorMap[run.status] ?? ""}`}>
          {run.status}
        </span>
      </div>
    </article>
  );
}
