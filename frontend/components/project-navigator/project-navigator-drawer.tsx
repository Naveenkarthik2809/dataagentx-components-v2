"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { SearchInput } from "@/components/ui/search-filter";
import { useProjectNavigatorStore } from "@/stores/project-navigator-store";
import { useWorkspacesStore } from "@/stores/workspaces-store";
import { useWorkspaceSetupStore } from "@/stores/workspace-store";
import { usePipelinesStore } from "@/stores/pipelines-store";
import { useAgentsStore } from "@/stores/agents-store";
import { useAiModelsStore } from "@/stores/ai-models-store";
import { useSemanticModelStore } from "@/stores/semantic-model-store";
import { useDomainModelerStore } from "@/stores/domain-modeler-store";
import { useDataSourcesStore } from "@/stores/data-sources-store";

// ── Generic resource item ───────────────────────────────────────────────────

interface ResourceItem {
  id: string;
  name: string;
  href: string;
  meta?: string;
}

// ── Category folder ─────────────────────────────────────────────────────────

function CategoryFolder({
  groupId,
  label,
  icon,
  listHref,
  items,
  searchQuery,
  workspaceId,
}: {
  groupId: string;
  label: string;
  icon: string;
  listHref: string;
  items: ResourceItem[];
  searchQuery: string;
  workspaceId: string;
}) {
  const expandedGroups = useProjectNavigatorStore((s) => s.expandedGroups);
  const toggleGroup = useProjectNavigatorStore((s) => s.toggleGroup);
  const close = useProjectNavigatorStore((s) => s.close);
  const setActiveWorkspace = useWorkspaceSetupStore((s) => s.setActiveWorkspace);
  const router = useRouter();
  const isExpanded = expandedGroups.has(groupId);

  const filtered = searchQuery.trim()
    ? items.filter((i) => i.name.toLowerCase().includes(searchQuery.toLowerCase()))
    : items;

  const handleNavigate = () => {
    setActiveWorkspace(workspaceId);
    close();
    router.push(listHref);
  };

  return (
    <div>
      {/* Folder header */}
      <div className="flex items-center">
        <button
          type="button"
          onClick={() => toggleGroup(groupId)}
          className="flex flex-1 items-center gap-2 px-3 py-1.5 text-left text-sm text-on-surface hover:bg-surface-dim transition-colors"
          aria-expanded={isExpanded}
        >
          <Icon
            name={isExpanded ? "expand_more" : "chevron_right"}
            size={16}
            className="text-on-surface-variant shrink-0"
          />
          <Icon name={icon} size={15} className="text-on-surface-variant shrink-0" />
          <span className="flex-1 truncate">{label}</span>
          <span className="inline-flex items-center justify-center min-w-[18px] h-4 px-1 rounded-full bg-surface-dim text-on-surface-variant text-xs font-medium">
            {filtered.length}
          </span>
        </button>
        {/* Navigate to full list within the workspace */}
        <button
          type="button"
          onClick={handleNavigate}
          className="px-2 py-1.5 text-on-surface-variant/50 hover:text-primary transition-colors shrink-0"
          title={`Open ${label}`}
        >
          <Icon name="open_in_new" size={13} />
        </button>
      </div>

      {/* Individual items */}
      {isExpanded && (
        <ul className="pb-1">
          {filtered.length === 0 ? (
            <li className="px-10 py-1.5 text-xs text-on-surface-variant/60">No items</li>
          ) : (
            filtered.map((item) => (
              <li key={item.id}>
                <Link
                  href={item.href}
                  onClick={close}
                  className="flex w-full items-center gap-2 py-1.5 pl-10 pr-3 text-sm text-on-surface hover:bg-surface-dim transition-colors min-w-0"
                >
                  <span className="truncate flex-1">{item.name}</span>
                  {item.meta && (
                    <span className="shrink-0 text-on-surface-variant text-xs">{item.meta}</span>
                  )}
                </Link>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

// ── Workspace section ───────────────────────────────────────────────────────

function WorkspaceSection({
  workspaceId,
  workspaceName,
  workspaceStatus,
  searchQuery,
  pipelines,
  dataSources,
  agents,
  aiModels,
  semanticModels,
  domainModels,
}: {
  workspaceId: string;
  workspaceName: string;
  workspaceStatus: string;
  searchQuery: string;
  pipelines: ResourceItem[];
  dataSources: ResourceItem[];
  agents: ResourceItem[];
  aiModels: ResourceItem[];
  semanticModels: ResourceItem[];
  domainModels: ResourceItem[];
}) {
  const expandedGroups = useProjectNavigatorStore((s) => s.expandedGroups);
  const toggleGroup = useProjectNavigatorStore((s) => s.toggleGroup);
  const isExpanded = expandedGroups.has(workspaceId);

  const nameMatches = workspaceName.toLowerCase().includes(searchQuery.toLowerCase());
  const anyItemMatches =
    searchQuery.trim() &&
    [pipelines, dataSources, agents, aiModels, semanticModels, domainModels].some((group) =>
      group.some((i) => i.name.toLowerCase().includes(searchQuery.toLowerCase()))
    );

  if (searchQuery.trim() && !nameMatches && !anyItemMatches) return null;

  const statusColor =
    workspaceStatus === "active"
      ? "text-tertiary"
      : workspaceStatus === "suspended"
      ? "text-error"
      : "text-on-surface-variant";

  return (
    <div className="border-b border-outline-variant last:border-b-0">
      {/* Workspace header */}
      <button
        type="button"
        onClick={() => toggleGroup(workspaceId)}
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
          {workspaceName}
        </span>
        <span className={`text-xs font-medium ${statusColor}`}>
          {workspaceStatus}
        </span>
      </button>

      {/* Category folders */}
      {isExpanded && (
        <div className="pl-4 border-t border-outline-variant">
          <CategoryFolder
            groupId={`${workspaceId}-pipelines`}
            label="Pipelines"
            icon="account_tree"
            listHref="/pipelines/builder"
            items={pipelines}
            searchQuery={searchQuery}
            workspaceId={workspaceId}
          />
          <CategoryFolder
            groupId={`${workspaceId}-data-sources`}
            label="Data Sources"
            icon="database"
            listHref="/data/connections"
            items={dataSources}
            searchQuery={searchQuery}
            workspaceId={workspaceId}
          />
          <CategoryFolder
            groupId={`${workspaceId}-agents`}
            label="Agents"
            icon="smart_toy"
            listHref="/agents/library"
            items={agents}
            searchQuery={searchQuery}
            workspaceId={workspaceId}
          />
          <CategoryFolder
            groupId={`${workspaceId}-ai-models`}
            label="AI Models"
            icon="model_training"
            listHref="/ai-models/registry"
            items={aiModels}
            searchQuery={searchQuery}
            workspaceId={workspaceId}
          />
          <CategoryFolder
            groupId={`${workspaceId}-semantic-models`}
            label="Semantic Models"
            icon="schema"
            listHref="/models/semantic"
            items={semanticModels}
            searchQuery={searchQuery}
            workspaceId={workspaceId}
          />
          <CategoryFolder
            groupId={`${workspaceId}-domain-models`}
            label="Domain Models"
            icon="workspaces"
            listHref="/models/domain-models"
            items={domainModels}
            searchQuery={searchQuery}
            workspaceId={workspaceId}
          />
        </div>
      )}
    </div>
  );
}

// ── Main drawer ─────────────────────────────────────────────────────────────

export function ProjectNavigatorDrawer() {
  const isOpen = useProjectNavigatorStore((s) => s.isOpen);
  const searchQuery = useProjectNavigatorStore((s) => s.searchQuery);
  const setSearchQuery = useProjectNavigatorStore((s) => s.setSearchQuery);
  const close = useProjectNavigatorStore((s) => s.close);

  const workspaces = useWorkspacesStore((s) => s.data);
  const fetchWorkspaces = useWorkspacesStore((s) => s.fetch);
  const activeWorkspaceId = useWorkspaceSetupStore((s) => s.activeWorkspaceId);

  const pipelines = usePipelinesStore((s) => s.data);
  const fetchPipelines = usePipelinesStore((s) => s.fetch);

  const agents = useAgentsStore((s) => s.data);
  const fetchAgents = useAgentsStore((s) => s.fetch);

  const aiModels = useAiModelsStore((s) => s.data);
  const fetchAiModels = useAiModelsStore((s) => s.fetch);

  const semanticModels = useSemanticModelStore((s) => s.data);
  const fetchSemantic = useSemanticModelStore((s) => s.fetch);

  const domainModels = useDomainModelerStore((s) => s.data);
  const fetchDomain = useDomainModelerStore((s) => s.fetch);

  const dataSources = useDataSourcesStore((s) => s.data);
  const fetchDataSources = useDataSourcesStore((s) => s.fetch);

  const drawerRef = useRef<HTMLElement>(null);

  // Fetch all data when drawer opens
  useEffect(() => {
    if (!isOpen) return;
    fetchWorkspaces();
    fetchPipelines();
    fetchAgents();
    fetchAiModels();
    fetchSemantic();
    fetchDomain();
    fetchDataSources();
  }, [isOpen, fetchWorkspaces, fetchPipelines, fetchAgents, fetchAiModels, fetchSemantic, fetchDomain, fetchDataSources]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, close]);

  // Close on outside click
  useEffect(() => {
    if (!isOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (drawerRef.current && !drawerRef.current.contains(e.target as Node)) close();
    };
    const t = setTimeout(() => document.addEventListener("mousedown", onOutside), 0);
    return () => { clearTimeout(t); document.removeEventListener("mousedown", onOutside); };
  }, [isOpen, close]);

  // Map real data to ResourceItem shapes
  const pipelineItems: ResourceItem[] = pipelines.map((p) => ({
    id: p.id,
    name: p.name,
    href: `/pipelines/builder?id=${p.id}`,
    meta: p.status,
  }));

  const dataSourceItems: ResourceItem[] = dataSources.map((d) => ({
    id: d.id,
    name: d.name,
    href: `/data/connections?open=${d.id}`,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    meta: (d as unknown as Record<string, any>).connectorType ?? (d as unknown as Record<string, any>).type ?? "",
  }));

  const agentItems: ResourceItem[] = agents.map((a) => ({
    id: a.id,
    name: a.name,
    href: `/agents/library/${a.id}`,
    meta: a.status,
  }));

  const aiModelItems: ResourceItem[] = aiModels.map((m) => ({
    id: m.id,
    name: m.name,
    href: `/ai-models/registry/${m.id}`,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    meta: (m as unknown as Record<string, any>).provider ?? "",
  }));

  const semanticItems: ResourceItem[] = semanticModels.map((m) => ({
    id: m.id,
    name: m.name,
    href: `/models/semantic/${m.id}`,
    meta: m.version,
  }));

  const domainItems: ResourceItem[] = domainModels.map((m) => ({
    id: m.id,
    name: m.name,
    href: `/models/domain-models/${m.id}`,
    meta: m.version,
  }));

  if (!isOpen) return null;

  return (
    <aside
      ref={drawerRef}
      className="fixed top-[var(--topbar-height)] right-0 bottom-0 w-[var(--copilot-width)] z-20 flex flex-col bg-surface-container-lowest shadow-card border-l border-outline-variant"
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
          type="button"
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

      {/* Workspace tree */}
      <div className="flex-1 overflow-y-auto">
        {workspaces.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 px-4 gap-2">
            <Icon name="folder_off" size={36} className="text-on-surface-variant/30" />
            <p className="text-xs font-medium text-on-surface-variant text-center">
              No workspaces found
            </p>
          </div>
        ) : (
          workspaces.map((ws) => (
            <WorkspaceSection
              key={ws.id}
              workspaceId={ws.id}
              workspaceName={ws.name}
              workspaceStatus={ws.status}
              searchQuery={searchQuery}
              pipelines={ws.id === activeWorkspaceId ? pipelineItems : []}
              dataSources={ws.id === activeWorkspaceId ? dataSourceItems : []}
              agents={ws.id === activeWorkspaceId ? agentItems : []}
              aiModels={ws.id === activeWorkspaceId ? aiModelItems : []}
              semanticModels={ws.id === activeWorkspaceId ? semanticItems : []}
              domainModels={ws.id === activeWorkspaceId ? domainItems : []}
            />
          ))
        )}
      </div>
    </aside>
  );
}
