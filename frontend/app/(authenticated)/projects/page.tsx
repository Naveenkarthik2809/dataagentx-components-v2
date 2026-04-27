"use client";

import { useMemo, useState, useCallback } from "react";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { Icon } from "@/components/ui/icon";
import { Pagination } from "@/components/ui/pagination";
import { ProjectsSearchFilterBar } from "@/components/projects/search-filter-bar";
import { ProjectCard } from "@/components/projects/project-card";
import { CreateProjectModal } from "@/components/projects/create-project-modal";
import { useProjectsStore } from "@/stores/projects-store";
import type { Project } from "@/lib/mock/generators";

export default function ProjectsPage() {
  const [modalOpen, setModalOpen] = useState(false);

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

  // Client-side filtering, sorting, pagination
  const filteredSorted = useMemo(() => {
    let result = [...data];

    // Search filter
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q)
      );
    }

    // Status filter
    if (filters.status !== "all") {
      result = result.filter((p) => p.status === filters.status);
    }

    // Owner filter
    if (filters.owner !== "all") {
      result = result.filter((p) => p.owner === filters.owner);
    }

    // Environment filter
    if (filters.environment !== "all") {
      result = result.filter((p) => p.environment === filters.environment);
    }

    // Sort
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

  const handleArchive = useCallback(
    (project: Project) => archiveProject(project.id),
    [archiveProject]
  );

  const handleDelete = useCallback(
    (project: Project) => remove(project.id),
    [remove]
  );

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <div className="flex items-center justify-between mb-6">
        <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface">
          Projects
        </h1>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="flex items-center gap-2 bg-primary text-on-primary px-4 py-2.5 font-headline text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
        >
          <Icon name="add" size={20} />
          New Project
        </button>
      </div>

      <ProjectsSearchFilterBar />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-4">
        {paginatedData.map((project) => (
          <ProjectCard
            key={project.id}
            project={project}
            onArchive={handleArchive}
            onDelete={handleDelete}
          />
        ))}
      </div>

      {paginatedData.length === 0 && (
        <div className="text-center py-12 text-on-surface-variant font-body text-[length:var(--text-body-md)]">
          No projects found matching your criteria.
        </div>
      )}

      <Pagination
        page={page}
        pageSize={pageSize}
        totalCount={filteredSorted.length}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
      />

      <CreateProjectModal open={modalOpen} onClose={() => setModalOpen(false)} />
    </div>
  );
}
