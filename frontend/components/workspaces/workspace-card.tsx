"use client";

import { Icon } from "@/components/ui/icon";
import type { Workspace } from "@/stores/workspace-store";

const regionIconMap: Record<string, string> = {
  "us-east-1": "flag",
  "us-west-2": "flag",
  "eu-west-1": "public",
  "eu-central-1": "public",
  "ap-northeast-1": "travel_explore",
};

interface WorkspaceCardProps {
  workspace: Workspace;
  onEdit: () => void;
  onDelete: () => void;
}

export function WorkspaceCard({ workspace, onEdit, onDelete }: WorkspaceCardProps) {
  const iconName = regionIconMap[workspace.region] ?? "folder_special";

  return (
    <article className="bg-surface-container-lowest border border-outline-variant/30 p-8 flex flex-col shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform relative overflow-hidden group">
      {/* Decorative corner element */}
      <div className="absolute top-0 right-0 w-24 h-24 bg-surface-container-low -mr-4 -mt-4 rotate-12 transition-transform group-hover:rotate-45" />

      {/* Icon */}
      <div className="w-14 h-14 bg-surface-container-low flex items-center justify-center mb-6 border border-outline-variant/15 relative z-10">
        <Icon name={iconName} size={28} className="text-primary" filled />
      </div>

      {/* Title */}
      <h3 className="font-headline text-[length:var(--text-headline-md)] text-on-surface mb-3 tracking-tight relative z-10 break-words">
        {workspace.name}
      </h3>

      {/* Description */}
      <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mb-8 flex-1 relative z-10">
        {workspace.description || "No description provided."}
      </p>

      {/* Footer */}
      <div className="flex items-center justify-between border-t border-outline-variant/15 pt-6 mt-auto relative z-10">
        <div className="flex flex-col gap-1">
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
            {workspace.region} · {workspace.timezone}
          </span>
          {workspace.sourceStorage && (
            <span className="flex items-center gap-1 font-label text-[length:var(--text-label-sm)] text-primary">
              <Icon name="check_circle" size={14} filled />
              {workspace.sourceStorage === "github" ? "GitHub" : "GitLab"}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onDelete(); }}
            className="text-on-surface-variant hover:text-error p-1 transition-colors"
            aria-label="Delete workspace"
          >
            <Icon name="delete_outline" size={18} />
          </button>
          <button
            type="button"
            onClick={onEdit}
            className="border border-outline-variant text-on-surface font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest px-4 py-2 hover:bg-primary hover:text-on-primary hover:border-primary transition-colors"
          >
            Edit
          </button>
        </div>
      </div>
    </article>
  );
}
