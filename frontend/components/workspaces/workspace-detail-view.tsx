"use client";

import { useState, useCallback } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import type { Workspace, WorkspaceResource } from "@/stores/workspace-store";

interface WorkspaceDetailViewProps {
  workspace: Workspace;
  onBack: () => void;
}

const RESOURCE_SECTIONS = [
  { key: "pipelines" as const, label: "Pipelines", icon: "hub", href: "/pipelines/dashboard" },
  { key: "agents" as const, label: "Agents", icon: "smart_toy", href: "/agents/library" },
  { key: "semanticModels" as const, label: "Semantic Models", icon: "schema", href: "/models/semantic" },
  { key: "domainModels" as const, label: "Domain Models", icon: "category", href: "/models/domain-models" },
] as const;

type SectionKey = (typeof RESOURCE_SECTIONS)[number]["key"];

const STATUS_BG: Record<string, string> = {
  ACTIVE: "bg-tertiary/10 text-tertiary",
  DRAFT: "bg-amber-500/10 text-amber-600",
  INACTIVE: "bg-surface-container-high text-on-surface-variant",
  ERROR: "bg-error/10 text-error",
};

function ResourceRow({ resource, href, icon }: { resource: WorkspaceResource; href: string; icon: string }) {
  const statusClass = STATUS_BG[resource.status ?? ""] ?? "bg-surface-container-high text-on-surface-variant";
  return (
    <li className="flex items-center gap-3 px-5 py-3 hover:bg-surface-container-low/60 transition-colors group">
      <Icon name={icon} size={16} className="text-on-surface-variant/50 shrink-0" />
      <span className="font-body text-[length:var(--text-body-md)] text-on-surface flex-1 min-w-0 truncate">
        {resource.name}
      </span>
      {resource.status && (
        <span className={`px-2 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest shrink-0 ${statusClass}`}>
          {resource.status}
        </span>
      )}
      <Link
        href={href}
        className="flex items-center gap-1 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-primary opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
      >
        Open
        <Icon name="open_in_new" size={12} />
      </Link>
    </li>
  );
}

export function WorkspaceDetailView({ workspace, onBack }: WorkspaceDetailViewProps) {
  const [expanded, setExpanded] = useState<Set<SectionKey>>(
    new Set(RESOURCE_SECTIONS.map((s) => s.key)),
  );

  const toggle = useCallback((key: SectionKey) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const totalResources =
    workspace.resources.pipelines.length +
    workspace.resources.agents.length +
    workspace.resources.semanticModels.length +
    workspace.resources.domainModels.length;

  return (
    <div className="pt-6">
      {/* Back */}
      <button
        type="button"
        onClick={onBack}
        className="flex items-center gap-1 mb-6 font-label text-[length:var(--text-label-md)] text-on-surface-variant hover:text-primary transition-colors"
      >
        <Icon name="arrow_back" size={20} />
        <span className="uppercase tracking-widest">Back to Workspaces</span>
      </button>

      {/* Header card */}
      <div className="bg-surface-container-lowest border border-outline-variant/30 shadow-brutalist p-6 sm:p-8 mb-8">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="flex-1 min-w-0">
            <h1 className="font-headline text-[length:var(--text-headline-lg)] text-on-surface tracking-tight leading-tight mb-2 break-words">
              {workspace.name}
            </h1>
            {workspace.description && (
              <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant mb-4 max-w-2xl">
                {workspace.description}
              </p>
            )}
            <div className="flex items-center gap-3 flex-wrap font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
              <span className="px-2 py-0.5 bg-surface-container-high">{workspace.region}</span>
              <span className="px-2 py-0.5 bg-surface-container-high">{workspace.timezone}</span>
              {workspace.sourceStorage && (
                <span className="flex items-center gap-1 px-2 py-0.5 bg-primary/10 text-primary">
                  <Icon name="check_circle" size={12} filled />
                  {workspace.sourceStorage === "github" ? "GitHub" : "GitLab"}
                </span>
              )}
              <span className="px-2 py-0.5 bg-surface-container-high">{totalResources} resources</span>
            </div>
          </div>
        </div>
      </div>

      {/* Resource sections as individual cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {RESOURCE_SECTIONS.map((section) => {
          const items = workspace.resources[section.key];
          const isExpanded = expanded.has(section.key);

          return (
            <div
              key={section.key}
              className="bg-surface-container-lowest border border-outline-variant/30 shadow-brutalist flex flex-col"
            >
              {/* Section header */}
              <button
                type="button"
                onClick={() => toggle(section.key)}
                className="flex items-center gap-3 px-5 py-4 text-left hover:bg-surface-container-low/40 transition-colors border-b border-outline-variant/15"
                aria-expanded={isExpanded}
              >
                <div className="w-8 h-8 bg-primary/10 flex items-center justify-center shrink-0">
                  <Icon name={section.icon} size={18} className="text-primary" filled />
                </div>
                <span className="flex-1 font-headline text-[length:var(--text-title-md)] font-bold text-on-surface">
                  {section.label}
                </span>
                <span className="inline-flex items-center justify-center min-w-[28px] h-7 px-2 bg-surface-container-high font-label text-[length:var(--text-label-sm)] font-bold text-on-surface-variant">
                  {items.length}
                </span>
                <Icon
                  name={isExpanded ? "expand_less" : "expand_more"}
                  size={20}
                  className="text-on-surface-variant shrink-0"
                />
              </button>

              {/* Items */}
              {isExpanded && (
                <ul className="flex-1">
                  {items.length > 0 ? (
                    items.map((resource) => (
                      <ResourceRow
                        key={resource.id}
                        resource={resource}
                        href={section.href}
                        icon={section.icon}
                      />
                    ))
                  ) : (
                    <li className="flex items-center justify-center gap-2 px-5 py-8 text-on-surface-variant/60">
                      <Icon name="inbox" size={20} />
                      <span className="font-body text-[length:var(--text-body-sm)]">
                        No {section.label.toLowerCase()} yet
                      </span>
                    </li>
                  )}
                </ul>
              )}

              {/* Section footer — link to full page */}
              {items.length > 0 && (
                <Link
                  href={section.href}
                  className="flex items-center justify-center gap-2 px-5 py-3 border-t border-outline-variant/15 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-primary hover:bg-primary/5 transition-colors"
                >
                  View all {section.label.toLowerCase()}
                  <Icon name="arrow_forward" size={14} />
                </Link>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
