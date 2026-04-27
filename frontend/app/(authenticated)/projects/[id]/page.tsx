"use client";

import { useParams } from "next/navigation";
import Link from "next/link";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { Icon } from "@/components/ui/icon";
import { useProjectsStore } from "@/stores/projects-store";
import { ProjectOverviewTab } from "@/components/projects/tabs/project-overview-tab";
import { ProjectPipelinesTab } from "@/components/projects/tabs/project-pipelines-tab";
import { ProjectAgentsTab } from "@/components/projects/tabs/project-agents-tab";
import { ProjectSemanticModelsTab } from "@/components/projects/tabs/project-semantic-models-tab";
import { ProjectDataSourcesTab } from "@/components/projects/tabs/project-data-sources-tab";
import { ProjectSettingsTab } from "@/components/projects/tabs/project-settings-tab";
import { ResourceDrawer } from "@/components/projects/resource-drawer";
import type { ProjectDetailTab } from "@/lib/mock/generators";

const statusMap: Record<string, StatusType> = {
  Active: "healthy",
  Draft: "pending",
  Archived: "stopped",
};

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "pipelines", label: "Pipelines" },
  { id: "agents", label: "Agents" },
  { id: "semantic-models", label: "Semantic Models" },
  { id: "data-sources", label: "Data Sources" },
  { id: "settings", label: "Settings" },
] as const;

export default function ProjectDetailPage() {
  const params = useParams<{ id: string }>();
  const data = useProjectsStore((s) => s.data);
  const activeTab = useProjectsStore((s) => s.activeTab);
  const setActiveTab = useProjectsStore((s) => s.setActiveTab);

  const project = data.find((p) => p.id === params.id);

  if (!project) {
    return (
      <div className="p-[var(--content-padding)]">
        <BreadcrumbNav />
        <div className="flex flex-col items-center justify-center gap-4 py-16">
          <Icon name="folder_off" size={48} className="text-on-surface-variant" />
          <h1 className="font-headline text-[length:var(--text-title-md)] text-on-surface">
            Project not found
          </h1>
          <Link
            href="/projects"
            className="px-4 py-2 bg-primary text-on-primary font-headline text-[length:var(--text-label-md)] uppercase tracking-widest hover:bg-primary/90 transition-colors"
          >
            Back to Projects
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />

      {/* Header */}
      <div className="flex flex-col gap-3 mb-6">
        <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface">
          {project.name}
        </h1>
        <div className="flex items-center gap-3 flex-wrap">
          <StatusBadge
            status={statusMap[project.status] ?? "pending"}
            label={project.status}
          />
          <span className="px-2 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
            {project.environment}
          </span>
          <div className="flex items-center gap-1 text-on-surface-variant">
            <Icon name="person" size={14} />
            <span className="font-label text-[length:var(--text-label-sm)]">
              {project.owner}
            </span>
          </div>
          <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
            Updated {formatRelativeTime(project.lastUpdated)}
          </span>
        </div>
      </div>

      {/* Tab bar */}
      <div className="flex items-center gap-0 border-b border-outline-variant/50 mb-6">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as ProjectDetailTab)}
            className={`px-4 py-3 font-label text-[length:var(--text-label-md)] uppercase tracking-widest transition-colors ${
              activeTab === tab.id
                ? "border-b-2 border-primary text-primary"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {activeTab === "overview" && <ProjectOverviewTab project={project} />}
      {activeTab === "pipelines" && <ProjectPipelinesTab />}
      {activeTab === "agents" && <ProjectAgentsTab />}
      {activeTab === "semantic-models" && <ProjectSemanticModelsTab />}
      {activeTab === "data-sources" && <ProjectDataSourcesTab />}
      {activeTab === "settings" && <ProjectSettingsTab project={project} />}

      <ResourceDrawer />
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
