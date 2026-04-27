"use client";

import { useMemo, useState, useCallback } from "react";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { Icon } from "@/components/ui/icon";
import { Pagination } from "@/components/ui/pagination";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { ProjectsSearchFilterBar } from "@/components/projects/search-filter-bar";
import { ProjectCard } from "@/components/projects/project-card";
import { useProjectsStore } from "@/stores/projects-store";
import { useCreateProjectStore } from "@/stores/create-project-store";
import type { Project } from "@/lib/mock/generators";

export default function ProjectsPage() {
  const openCreateProject = useCreateProjectStore((s) => s.open);
  const openEditProject = useCreateProjectStore((s) => s.openEdit);

  const data = useProjectsStore((s) => s.data);
  const searchQuery = useProjectsStore((s) => s.searchQuery);
  const filters = useProjectsStore((s) => s.filters);
  const sortBy = useProjectsStore((s) => s.sortBy);
  const page = useProjectsStore((s) => s.page);
  const pageSize = useProjectsStore((s) => s.pageSize);
  const setPage = useProjectsStore((s) => s.setPage);
  const setPageSize = useProjectsStore((s) => s.setPageSize);
  const archiveProject = useProjectsStore((s) => s.archiveProject);
  const remove = useProjectsStore((s) => s.remove);

  // Confirmation dialog state
  const [confirmAction, setConfirmAction] = useState<{
    type: "archive" | "delete";
    project: Project;
  } | null>(null);

  // Client-side filtering, sorting, pagination
  const filteredSorted = useMemo(() => {
    let result = [...data];

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q)
      );
    }

    if (filters.status !== "all") {
      result = result.filter((p) => p.status === filters.status);
    }
    if (filters.owner !== "all") {
      result = result.filter((p) => p.owner === filters.owner);
    }
    if (filters.environment !== "all") {
      result = result.filter((p) => p.environment === filters.environment);
    }

    result.sort((a, b) => {
      switch (sortBy) {
        case "nameAsc":
          return a.name.localeCompare(b.name);
        case "nameDesc":
          return b.name.localeCompare(a.name);
        case "mostResources": {
          const totalA = a.resources.pipelines + a.resources.agents + a.resources.semanticModels + a.resources.dataSources;
          const totalB = b.resources.pipelines + b.resources.agents + b.resources.semanticModels + b.resources.dataSources;
          return totalB - totalA;
        }
        case "lastUpdated":
        default:
          return new Date(b.lastUpdated).getTime() - new Date(a.lastUpdated).getTime();
      }
    });

    return result;
  }, [data, searchQuery, filters, sortBy]);

  const paginatedData = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredSorted.slice(start, start + pageSize);
  }, [filteredSorted, page, pageSize]);

  const handlePageChange = useCallback((p: number) => setPage(p), [setPage]);
  const handlePageSizeChange = useCallback(
    (size: number) => setPageSize(size),
    [setPageSize]
  );

  const handleEdit = useCallback(
    (project: Project) => openEditProject(project),
    [openEditProject]
  );

  const handleArchive = useCallback(
    (project: Project) => setConfirmAction({ type: "archive", project }),
    []
  );

  const handleDelete = useCallback(
    (project: Project) => setConfirmAction({ type: "delete", project }),
    []
  );

  const handleConfirm = useCallback(async () => {
    if (!confirmAction) return;
    if (confirmAction.type === "archive") {
      await archiveProject(confirmAction.project.id);
    } else {
      await remove(confirmAction.project.id);
    }
    setConfirmAction(null);
  }, [confirmAction, archiveProject, remove]);

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <div className="flex items-center justify-between mb-6">
        <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface">
          Workspaces
        </h1>
        <button
          type="button"
          onClick={() => openCreateProject()}
          className="flex items-center gap-2 bg-primary text-on-primary px-4 py-2.5 font-headline text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
        >
          <Icon name="add" size={20} />
          New Workspace
        </button>
      </div>

      <ProjectsSearchFilterBar />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-4">
        {paginatedData.map((project) => (
          <ProjectCard
            key={project.id}
            project={project}
            onEdit={handleEdit}
            onArchive={handleArchive}
            onDelete={handleDelete}
          />
        ))}
      </div>

      {paginatedData.length === 0 && (
        <div className="text-center py-12 text-on-surface-variant font-body text-[length:var(--text-body-md)]">
          No workspaces found matching your criteria.
        </div>
      )}

      <Pagination
        page={page}
        pageSize={pageSize}
        totalCount={filteredSorted.length}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
      />

      {/* Confirmation Dialog for Archive / Delete */}
      <ConfirmationDialog
        open={!!confirmAction}
        title={
          confirmAction?.type === "archive"
            ? "Archive Project"
            : "Delete Project"
        }
        message={
          confirmAction?.type === "archive"
            ? `Are you sure you want to archive "${confirmAction.project.name}"? You can restore it later.`
            : `Are you sure you want to permanently delete "${confirmAction?.project.name}"? This action cannot be undone.`
        }
        confirmLabel={confirmAction?.type === "archive" ? "Archive" : "Delete"}
        variant={confirmAction?.type === "archive" ? "warning" : "danger"}
        onConfirm={handleConfirm}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
