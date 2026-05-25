"use client";

import { Icon } from "@/components/ui/icon";
import type { Workspace } from "@/lib/mock/generators/admin";

interface WorkspaceCardProps { workspace: Workspace; onOpen: () => void; onDelete: () => void; }

const planColorMap: Record<string, string> = { free: "bg-surface-container-low text-on-surface-variant", pro: "bg-primary/10 text-primary", enterprise: "bg-[#34c759]/10 text-[#34c759]" };
const statusColorMap: Record<string, string> = { active: "bg-[#34c759]/10 text-[#34c759]", suspended: "bg-error/10 text-error" };

export function WorkspaceCard({ workspace, onOpen, onDelete }: WorkspaceCardProps) {
  return (
    <article className="bg-surface-container-lowest border border-transparent rounded-lg shadow-card hover:shadow-lg transition-all p-4 flex flex-col">
      <div className="flex items-center gap-2 mb-1">
        <div className="w-9 h-9 bg-surface-container-low flex items-center justify-center shrink-0 rounded-lg border border-transparent">
          <Icon name="workspaces" size={20} className="text-primary" filled />
        </div>
        <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface tracking-tight truncate flex-1 min-w-0">{workspace.name}</h3>
        <span className={`text-xs font-medium rounded-full px-3 py-1 shrink-0 ${statusColorMap[workspace.status] ?? ""}`}>{workspace.status}</span>
        <button type="button" onClick={onOpen} className="text-on-surface-variant hover:text-primary p-0.5 shrink-0 transition-colors" aria-label="View"><Icon name="open_in_new" size={14} /></button>
      </div>
      <p className="font-body text-xs text-on-surface-variant mb-4">{workspace.description}</p>
      <div className="flex items-center justify-between border-t border-outline-variant/15 pt-3 mt-auto">
        <span className={`text-xs font-medium rounded-full px-3 py-1 shrink-0 ${planColorMap[workspace.plan] ?? ""}`}>{workspace.plan}</span>
        <span className="text-xs font-medium text-on-surface-variant">{workspace.memberCount} members</span>
      </div>
    </article>
  );
}
