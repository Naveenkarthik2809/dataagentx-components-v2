"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import type { Project } from "@/lib/mock/generators";

const statusMap: Record<Project["status"], StatusType> = {
  Active: "healthy",
  Draft: "pending",
  Archived: "stopped",
};

interface ProjectCardProps {
  project: Project;
  onEdit?: (project: Project) => void;
  onArchive?: (project: Project) => void;
  onDelete?: (project: Project) => void;
}

export function ProjectCard({ project, onEdit, onArchive, onDelete }: ProjectCardProps) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [menuOpen]);

  const totalResources =
    project.resources.pipelines +
    project.resources.agents +
    project.resources.semanticModels;

  return (
    <div className="bg-surface-container-lowest shadow-brutalist p-5 flex flex-col gap-3">
      {/* Top row: status + environment */}
      <div className="flex items-center justify-between">
        <StatusBadge status={statusMap[project.status]} label={project.status} />
        <span className="px-2 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
          {project.environment}
        </span>
      </div>

      {/* Name */}
      <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">
        {project.name}
      </span>

      {/* Description (truncated 1 line) */}
      <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant truncate">
        {project.description}
      </p>

      {/* Owner */}
      <div className="flex items-center gap-1 text-on-surface-variant">
        <Icon name="person" size={14} />
        <span className="font-label text-[length:var(--text-label-sm)]">{project.owner}</span>
      </div>

      {/* Resource counts */}
      <div className="flex items-center gap-4 text-on-surface-variant">
        <div className="flex items-center gap-1">
          <Icon name="hub" size={14} />
          <span className="font-label text-[length:var(--text-label-sm)]">{project.resources.pipelines}</span>
        </div>
        <div className="flex items-center gap-1">
          <Icon name="smart_toy" size={14} />
          <span className="font-label text-[length:var(--text-label-sm)]">{project.resources.agents}</span>
        </div>
        <div className="flex items-center gap-1">
          <Icon name="account_tree" size={14} />
          <span className="font-label text-[length:var(--text-label-sm)]">{project.resources.semanticModels}</span>
        </div>
      </div>

      {/* Footer: last updated + actions */}
      <div className="flex items-center justify-between mt-auto pt-2 border-t border-outline-variant/50">
        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          Updated {formatRelativeTime(project.lastUpdated)}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => router.push(`/projects/${project.id}`)}
            className="px-3 py-1.5 bg-primary text-on-primary font-headline text-[length:var(--text-label-sm)] uppercase tracking-widest hover:bg-primary/90 transition-colors"
          >
            Open
          </button>
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="p-1 text-on-surface-variant hover:text-primary transition-colors"
              aria-label="More actions"
            >
              <Icon name="more_vert" size={20} />
            </button>
            {menuOpen && (
              <div className="absolute right-0 bottom-full mb-1 z-20 bg-surface-container-lowest shadow-brutalist min-w-[140px]">
                <button
                  type="button"
                  onClick={() => { setMenuOpen(false); onEdit?.(project); }}
                  className="w-full text-left px-4 py-2 font-label text-[length:var(--text-label-md)] text-on-surface hover:bg-surface-container-low transition-colors"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => { setMenuOpen(false); onArchive?.(project); }}
                  className="w-full text-left px-4 py-2 font-label text-[length:var(--text-label-md)] text-on-surface hover:bg-surface-container-low transition-colors"
                >
                  Archive
                </button>
                <button
                  type="button"
                  onClick={() => { setMenuOpen(false); onDelete?.(project); }}
                  className="w-full text-left px-4 py-2 font-label text-[length:var(--text-label-md)] text-error hover:bg-surface-container-low transition-colors"
                >
                  Delete
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function formatRelativeTime(isoString: string): string {
  const now = new Date();
  const date = new Date(isoString);
  const diffMs = now.getTime() - date.getTime();
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffHours < 1) return "just now";
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}w ago`;
  return `${Math.floor(diffDays / 30)}mo ago`;
}
