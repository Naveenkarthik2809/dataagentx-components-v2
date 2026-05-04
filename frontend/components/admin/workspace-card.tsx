"use client";

import { Icon } from "@/components/ui/icon";
import type { Workspace } from "@/lib/mock/generators/admin";

interface WorkspaceCardProps { workspace: Workspace; onOpen: () => void; onDelete: () => void; }

const planColorMap: Record<string, string> = { free: "bg-surface-container-high text-on-surface", pro: "bg-primary text-on-primary", enterprise: "bg-tertiary text-on-primary" };
const statusColorMap: Record<string, string> = { active: "bg-tertiary text-on-primary", suspended: "bg-error text-on-primary" };

export function WorkspaceCard({ workspace, onOpen, onDelete }: WorkspaceCardProps) {
  return (
    <article className="bg-surface-container-lowest border border-outline-variant p-4 flex flex-col relative">
      <button type="button" onClick={onOpen} className="absolute top-3 right-3 text-on-surface-variant hover:text-primary p-1 transition-colors" aria-label="View"><Icon name="open_in_new" size={16} /></button>
      <div className="w-9 h-9 bg-surface-container-low flex items-center justify-center mb-3 border border-outline-variant/15">
        <Icon name="workspaces" size={20} className="text-primary" filled />
      </div>
      <div className="flex items-center gap-2 mb-1">
        <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface tracking-tight break-words">{workspace.name}</h3>
        <span className={`px-2 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider shrink-0 ${statusColorMap[workspace.status] ?? ""}`}>{workspace.status}</span>
      </div>
      <p className="font-body text-xs text-on-surface-variant mb-4">{workspace.description}</p>
      <span className={`px-2 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider self-start mb-3 ${planColorMap[workspace.plan] ?? ""}`}>{workspace.plan}</span>
      <div className="flex items-center justify-between border-t border-outline-variant/15 pt-3 mt-auto">
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">{workspace.memberCount} members</span>
      </div>
    </article>
  );
}
