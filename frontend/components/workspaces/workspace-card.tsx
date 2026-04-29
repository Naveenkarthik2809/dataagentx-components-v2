"use client";

import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import type { Workspace } from "@/stores/workspace-store";

const regionLabelMap: Record<string, string> = {
  "us-east-1": "US East",
  "us-west-2": "US West",
  "eu-west-1": "EU West",
  "eu-central-1": "EU Central",
  "ap-northeast-1": "AP Tokyo",
};

interface WorkspaceCardProps {
  workspace: Workspace;
  isActive?: boolean;
  onEdit: () => void;
  onDelete: () => void;
}

export function WorkspaceCard({ workspace, isActive, onEdit, onDelete }: WorkspaceCardProps) {
  const regionLabel = regionLabelMap[workspace.region] ?? workspace.region;
  const totalResources =
    workspace.resources.pipelines.length +
    workspace.resources.agents.length +
    workspace.resources.semanticModels.length +
    workspace.resources.domainModels.length;

  return (
    <article className={`bg-surface-container-lowest flex flex-col shadow-[var(--shadow-brutalist-soft)] hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform relative overflow-hidden group ${isActive ? "border-2 border-primary" : "border border-outline-variant/30"}`}>
      {/* Decorative corner */}
      <div className="absolute top-0 right-0 w-20 h-20 bg-surface-container-low -mr-3 -mt-3 rotate-12 transition-transform group-hover:rotate-45" />

      {/* Body */}
      <div className="p-6 flex flex-col flex-1 relative z-10">
        {/* Top row: region badge + source badge */}
        <div className="flex items-center justify-between mb-4">
          <span className="px-2 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant truncate">
            {regionLabel}
          </span>
          {workspace.sourceStorage && (
            <span className="flex items-center gap-1 font-label text-[length:var(--text-label-sm)] text-primary truncate">
              <Icon name="check_circle" size={12} filled />
              {workspace.sourceStorage === "github" ? "GitHub" : "GitLab"}
            </span>
          )}
        </div>

        {/* Title */}
        <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface mb-2 tracking-tight break-words line-clamp-2 leading-snug">
          {workspace.name}
        </h3>

        {/* Description */}
        <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mb-5 flex-1 line-clamp-2">
          {workspace.description || "No description provided."}
        </p>

        {/* Resource counts */}
        <div className="flex items-center gap-3 flex-wrap">
          <ResourceBadge icon="hub" count={workspace.resources.pipelines.length} label="Pipelines" />
          <ResourceBadge icon="smart_toy" count={workspace.resources.agents.length} label="Agents" />
          <ResourceBadge icon="schema" count={workspace.resources.semanticModels.length} label="Models" />
          <ResourceBadge icon="category" count={workspace.resources.domainModels.length} label="Domains" />
        </div>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between border-t border-outline-variant/15 px-6 py-4 relative z-10">
        <div className="flex items-center gap-2">
          <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
            {totalResources} resources
          </span>
          {isActive && (
            <span className="px-2 py-0.5 bg-primary text-on-primary font-label text-[10px] font-bold uppercase tracking-wider">
              Active
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onDelete(); }}
            className="text-on-surface-variant hover:text-error p-1.5 transition-colors"
            aria-label="Delete workspace"
          >
            <Icon name="delete_outline" size={16} />
          </button>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onEdit(); }}
            className="text-on-surface-variant hover:text-primary p-1.5 transition-colors"
            aria-label="Edit workspace"
          >
            <Icon name="edit" size={16} />
          </button>
          <Link
            href={`/projects/${workspace.id}`}
            className="bg-primary text-on-primary font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest px-4 py-1.5 hover:bg-primary/90 transition-colors"
          >
            View
          </Link>
        </div>
      </div>
    </article>
  );
}

function ResourceBadge({ icon, count, label }: { icon: string; count: number; label: string }) {
  return (
    <div className="flex items-center gap-1 text-on-surface-variant" title={label}>
      <Icon name={icon} size={14} />
      <span className="font-label text-[length:var(--text-label-sm)]">{count}</span>
    </div>
  );
}
