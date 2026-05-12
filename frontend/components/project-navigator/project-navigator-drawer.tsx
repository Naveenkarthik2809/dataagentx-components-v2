"use client";

import { useEffect, useCallback, useRef, useMemo } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { SearchInput } from "@/components/ui/search-filter";
import { useProjectNavigatorStore } from "@/stores/project-navigator-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import {
  ProjectNavigatorGroup,
} from "./project-navigator-group";
import type { NavigatorItemData, NavigatorResourceType } from "./project-navigator-item";
import {
  navigatorProjects,
  type NavigatorProject,
} from "@/lib/mock/generators/project-navigator";

// ── Build NavigatorItemData arrays for a project ────────────────────────────

function buildProjectItems(project: NavigatorProject) {
  const pipelines: NavigatorItemData[] = project.pipelines.map((p) => ({
    type: "pipeline" as const,
    item: p,
  }));
  const agents: NavigatorItemData[] = project.agents.map((a) => ({
    type: "agent" as const,
    item: a,
  }));
  const aiModels: NavigatorItemData[] = project.aiModels.map((m) => ({
    type: "ai-model" as const,
    item: m,
  }));
  const semanticModels: NavigatorItemData[] = project.semanticModels.map((m) => ({
    type: "semantic-model" as const,
    item: m,
  }));
  const dataSources: NavigatorItemData[] = project.dataSources.map((d) => ({
    type: "data-source" as const,
    item: d,
  }));
  return { pipelines, agents, aiModels, semanticModels, dataSources };
}

// ── Status color mapping ────────────────────────────────────────────────────

const PROJECT_STATUS_COLOR: Record<string, string> = {
  Active: "text-tertiary",
  Draft: "text-amber-500",
  Archived: "text-on-surface-variant",
};

// ── Project section component ───────────────────────────────────────────────

function ProjectSection({
  project,
  searchQuery,
  onNavigate,
}: {
  project: NavigatorProject;
  searchQuery: string;
  onNavigate: (type: NavigatorResourceType, id: string, nodeId?: string) => void;
}) {
  const expandedGroups = useProjectNavigatorStore((s) => s.expandedGroups);
  const toggleGroup = useProjectNavigatorStore((s) => s.toggleGroup);
  const isExpanded = expandedGroups.has(project.id);

  const items = useMemo(() => buildProjectItems(project), [project]);

  // Count total resources matching search
  const totalResources = useMemo(() => {
    if (!searchQuery.trim()) {
      return (
        project.pipelines.length +
        project.agents.length +
        project.aiModels.length +
        project.semanticModels.length +
        project.dataSources.length
      );
    }
    const q = searchQuery.toLowerCase();
    const match = (name: string) => name.toLowerCase().includes(q);
    return (
      project.pipelines.filter((p) => match(p.name)).length +
      project.agents.filter((a) => match(a.name)).length +
      project.aiModels.filter((m) => match(m.name)).length +
      project.semanticModels.filter((m) => match(m.name)).length +
      project.dataSources.filter((d) => match(d.name)).length
    );
  }, [project, searchQuery]);

  // Also check if project name matches search
  const projectNameMatches = useMemo(() => {
    if (!searchQuery.trim()) return true;
    return project.name.toLowerCase().includes(searchQuery.toLowerCase());
  }, [project.name, searchQuery]);

  // Hide project if no resources match and project name doesn't match
  if (totalResources === 0 && !projectNameMatches) return null;

  const statusColor = PROJECT_STATUS_COLOR[project.status] ?? "text-on-surface-variant";

  return (
    <div className="border-b border-outline-variant last:border-b-0">
      {/* Project header */}
      <button
        type="button"
        onClick={() => toggleGroup(project.id)}
        className="flex w-full items-center gap-2 px-3 py-2.5 text-left hover:bg-surface-dim transition-colors"
        aria-expanded={isExpanded}
      >
        <Icon
          name={isExpanded ? "expand_more" : "chevron_right"}
          size={18}
          className="text-on-surface-variant shrink-0"
        />
        <Icon name="folder_special" size={18} className="text-primary shrink-0" />
        <span className="flex-1 truncate font-headline text-sm font-bold text-on-surface">
          {project.name}
        </span>
        <span className={`font-label text-[length:var(--text-label-sm)] uppercase tracking-widest ${statusColor}`}>
          {project.status}
        </span>
      </button>

      {/* Nested resource groups */}
      {isExpanded && (
        <div className="pl-4">
          {items.pipelines.length > 0 && (
            <ProjectNavigatorGroup
              groupId={`${project.id}-pipelines`}
              label="Pipelines"
              items={items.pipelines}
              searchQuery={projectNameMatches && searchQuery ? "" : searchQuery}
              onNavigate={onNavigate}
            />
          )}
          {items.agents.length > 0 && (
            <ProjectNavigatorGroup
              groupId={`${project.id}-agents`}
              label="Agents"
              items={items.agents}
              searchQuery={projectNameMatches && searchQuery ? "" : searchQuery}
              onNavigate={onNavigate}
            />
          )}
          {items.aiModels.length > 0 && (
            <ProjectNavigatorGroup
              groupId={`${project.id}-ai-models`}
              label="AI Models"
              items={items.aiModels}
              searchQuery={projectNameMatches && searchQuery ? "" : searchQuery}
              onNavigate={onNavigate}
            />
          )}
          {items.semanticModels.length > 0 && (
            <ProjectNavigatorGroup
              groupId={`${project.id}-semantic-models`}
              label="Semantic Models"
              items={items.semanticModels}
              searchQuery={projectNameMatches && searchQuery ? "" : searchQuery}
              onNavigate={onNavigate}
            />
          )}
          {items.dataSources.length > 0 && (
            <ProjectNavigatorGroup
              groupId={`${project.id}-data-sources`}
              label="Data Sources"
              items={items.dataSources}
              searchQuery={projectNameMatches && searchQuery ? "" : searchQuery}
              onNavigate={onNavigate}
            />
          )}
        </div>
      )}
    </div>
  );
}

// ── Main drawer component ───────────────────────────────────────────────────

export function ProjectNavigatorDrawer() {
  const isOpen = useProjectNavigatorStore((s) => s.isOpen);
  const searchQuery = useProjectNavigatorStore((s) => s.searchQuery);
  const setSearchQuery = useProjectNavigatorStore((s) => s.setSearchQuery);
  const close = useProjectNavigatorStore((s) => s.close);

  const router = useRouter();
  const drawerRef = useRef<HTMLElement>(null);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, close]);

  // Close on click outside
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (drawerRef.current && !drawerRef.current.contains(e.target as Node)) {
        close();
      }
    };
    const timer = setTimeout(() => {
      document.addEventListener("mousedown", handleClickOutside);
    }, 0);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen, close]);

  // Navigation callback
  const handleNavigate = useCallback(
    (type: NavigatorResourceType, id: string, nodeId?: string) => {
      close();
      switch (type) {
        case "pipeline": {
          usePipelineBuilderStore.getState().openPipeline(id);
          if (nodeId) {
            useWorkspaceStore.getState().selectNode(nodeId);
          }
          router.push("/pipelines/builder?mode=canvas");
          break;
        }
        case "agent":
          router.push("/agents/library");
          break;
        case "ai-model":
          router.push("/ai-models/registry");
          break;
        case "semantic-model":
          router.push("/models/semantic");
          break;
        case "data-source":
          router.push("/data/connections");
          break;
      }
    },
    [close, router],
  );

  if (!isOpen) return null;

  return (
    <aside
      ref={drawerRef}
      className="fixed top-[var(--topbar-height)] right-0 bottom-0 w-[var(--copilot-width)] z-20 flex flex-col bg-surface-container shadow-brutalist-left border-l border-outline-variant"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-outline-variant shrink-0">
        <div className="flex items-center gap-2">
          <Icon name="account_tree" className="text-primary" size={20} />
          <span className="font-headline font-bold text-on-surface text-sm">
            Project Navigator
          </span>
        </div>
        <button
          onClick={close}
          className="p-1 hover:bg-surface-dim transition-colors"
          aria-label="Close Project Navigator"
        >
          <Icon name="close" size={18} />
        </button>
      </div>

      {/* Search */}
      <div className="px-4 py-2 border-b border-outline-variant shrink-0">
        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search..."
        />
      </div>

      {/* Project tree */}
      <div className="flex-1 overflow-y-auto">
        {navigatorProjects.map((project) => (
          <ProjectSection
            key={project.id}
            project={project}
            searchQuery={searchQuery}
            onNavigate={handleNavigate}
          />
        ))}
      </div>
    </aside>
  );
}
