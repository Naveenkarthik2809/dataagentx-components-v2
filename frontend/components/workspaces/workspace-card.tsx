"use client";

import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import type { Workspace } from "@/stores/workspace-store";
import { displayWorkspaceName } from "@/lib/utils/workspace-name";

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
}

export function WorkspaceCard({ workspace, isActive }: WorkspaceCardProps) {
  const regionLabel = regionLabelMap[workspace.region] ?? workspace.region;
  const totalResources =
    workspace.resources.pipelines.length +
    workspace.resources.agents.length +
    workspace.resources.semanticModels.length +
    workspace.resources.domainModels.length;

  return (
    <article className={`bg-surface-container-lowest shadow-sm flex flex-col ${isActive ? "border-2 border-primary" : "border border-outline-variant/30"}`}>
      {/* Body */}
      <div className="p-3 flex flex-col flex-1">
        {/* Title row: name + view link on the same line */}
        <div className="flex items-start justify-between gap-2 mb-1">
          <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface tracking-tight truncate leading-snug">
            {displayWorkspaceName(workspace.name)}
          </h3>
          <Link href={`/projects/${workspace.id}`} className="text-on-surface-variant hover:text-primary p-0.5 shrink-0 transition-colors" aria-label="View">
            <Icon name="open_in_new" size={14} />
          </Link>
        </div>

        {/* Description */}
        <p className="font-body text-[11px] text-on-surface-variant mb-2 flex-1 line-clamp-2">
          {workspace.description || "No description provided."}
        </p>

        {/* Region + source storage badges (only if set) */}
        {(regionLabel || workspace.sourceStorage) && (
          <div className="flex items-center gap-2 mb-2">
            {regionLabel && (
              <span className="px-2 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant truncate">
                {regionLabel}
              </span>
            )}
            {workspace.sourceStorage && (
              <span className="flex items-center gap-1 font-label text-[length:var(--text-label-sm)] text-primary truncate">
                <Icon name="check_circle" size={12} filled />
                {workspace.sourceStorage === "github" ? "GitHub" : "GitLab"}
              </span>
            )}
          </div>
        )}

        {/* Resource counts */}
        <div className="flex items-center gap-3 flex-wrap">
          <ResourceBadge icon="hub" count={workspace.resources.pipelines.length} label="Pipelines" />
          <ResourceBadge icon="smart_toy" count={workspace.resources.agents.length} label="Agents" />
          <ResourceBadge icon="schema" count={workspace.resources.semanticModels.length} label="Models" />
          <ResourceBadge icon="category" count={workspace.resources.domainModels.length} label="Domains" />
        </div>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between border-t border-outline-variant/15 px-3 py-2">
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
