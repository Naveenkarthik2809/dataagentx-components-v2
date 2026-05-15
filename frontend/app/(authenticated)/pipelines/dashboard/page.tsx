"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { PipelineProjectCard } from "@/components/pipelines/pipeline-project-card";
import { ViewSwitcher, type ViewMode } from "@/components/pipelines/view-switcher";
import { Pagination } from "@/components/ui/pagination";
import { SearchFilterBar, SelectFilter } from "@/components/ui/search-filter";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Icon } from "@/components/ui/icon";
import { useUrlState } from "@/hooks/use-url-state";
import { usePipelineListingStore } from "@/stores/pipeline-listing-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import type { PipelineProject } from "@/stores/pipeline-projects-store";

const statusMap: Record<string, StatusType> = {
  active: "healthy",
  draft: "pending",
  archived: "stopped",
};

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(12),
  search: z.string().default(""),
  status: z.string().default(""),
  sort: z.string().default("name"),
});

const statusOptions = [
  { label: "Active", value: "active" },
  { label: "Draft", value: "draft" },
  { label: "Archived", value: "archived" },
];

const sortOptions = [
  { label: "Name", value: "name" },
  { label: "Environment", value: "environment" },
  { label: "Created", value: "created_at" },
];

export default function PipelinesDashboardPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);
  const [view, setView] = useState<ViewMode>("grid");
  const [deleteTarget, setDeleteTarget] = useState<PipelineProject | null>(null);
  const router = useRouter();
  const projects = usePipelineListingStore((s) => s.projects);
  const fetchProjects = usePipelineListingStore((s) => s.fetchProjects);
  const removeProject = usePipelineListingStore((s) => s.removeProject);
  const loading = usePipelineListingStore((s) => s.loading);

  // Fetch pipeline projects from backend with server-side search/sort/filter params
  useEffect(() => {
    fetchProjects({
      search: urlState.search || undefined,
      status: urlState.status || undefined,
      sort: urlState.sort || undefined,
      order: "asc",
      page: urlState.page,
      pageSize: urlState.pageSize,
    });
  }, [urlState.search, urlState.status, urlState.sort, urlState.page, urlState.pageSize]); // eslint-disable-line react-hooks/exhaustive-deps

  const paginated = useMemo(() => {
    // Server handles pagination — projects from the store are already the current page
    return projects;
  }, [projects]);

  const handleSearchChange = useCallback(
    (search: string) => setUrlState({ search, page: 1 }),
    [setUrlState],
  );
  const handleStatusChange = useCallback(
    (status: string) => setUrlState({ status, page: 1 }),
    [setUrlState],
  );
  const handleSortChange = useCallback(
    (sort: string) => setUrlState({ sort, page: 1 }),
    [setUrlState],
  );
  const handlePageChange = useCallback(
    (page: number) => setUrlState({ page }),
    [setUrlState],
  );
  const handlePageSizeChange = useCallback(
    (pageSize: number) => setUrlState({ pageSize, page: 1 }),
    [setUrlState],
  );

  const handleOpen = async (project: PipelineProject) => {
    // Open the project — loads all its pipelines as tabs with the first one active
    await usePipelineBuilderStore.getState().openProject(project.id);
    const { currentPipelineId } = usePipelineBuilderStore.getState();

    if (currentPipelineId) {
      router.push(`/pipelines/builder?id=${currentPipelineId}`);
    } else {
      // No pipelines in this project — go to onboarding to create one
      router.push(`/pipelines/builder?mode=onboarding&projectId=${project.id}`);
    }
  };

  const tableColumns: ColumnDef<PipelineProject, unknown>[] = useMemo(
    () => [
      { accessorKey: "name", header: "Project" },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ getValue }) => {
          const s = getValue() as string;
          return <StatusBadge status={statusMap[s] ?? "pending"} label={s} />;
        },
      },
      { accessorKey: "environment", header: "Environment" },
      {
        accessorKey: "tags",
        header: "Tags",
        cell: ({ getValue }) => {
          const tags = getValue() as string[];
          return tags.length > 0 ? tags.slice(0, 3).join(", ") : "—";
        },
      },
      {
        accessorKey: "created_at",
        header: "Created",
        cell: ({ getValue }) =>
          new Date(getValue() as string).toLocaleDateString(),
      },
      {
        accessorKey: "updated_at",
        header: "Updated",
        cell: ({ getValue }) =>
          new Date(getValue() as string).toLocaleDateString(),
      },
    ],
    [],
  );

  return (
    <div className="p-[var(--content-padding)]">
      {/* Search, Filters & View Switcher */}
      <div className="flex items-end gap-4 mb-8 flex-wrap">
        <div className="flex-1 min-w-0">
          <SearchFilterBar
            searchValue={urlState.search}
            onSearchChange={handleSearchChange}
            searchPlaceholder="Search pipeline projects…"
          >
            <SelectFilter label="Status" value={urlState.status} options={statusOptions} onChange={handleStatusChange} />
            <SelectFilter label="Sort" value={urlState.sort} options={sortOptions} onChange={handleSortChange} />
          </SearchFilterBar>
        </div>
        <ViewSwitcher view={view} onChange={setView} />
      </div>

      {/* Empty State */}
      {projects.length === 0 && !loading && (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <Icon name="hub" size={48} className="text-on-surface-variant/40 mb-4" />
          <h3 className="text-lg font-medium text-on-surface mb-2">No pipeline projects found</h3>
          <p className="text-sm text-on-surface-variant max-w-md">
            {urlState.search || urlState.status
              ? "No pipeline projects match your current filters. Try adjusting your search or filter criteria."
              : "Get started by creating your first pipeline project."}
          </p>
        </div>
      )}

      {/* Grid View */}
      {projects.length > 0 && view === "grid" && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5 4xl:grid-cols-6 gap-8 mb-6">
            {paginated.map((project) => (
              <PipelineProjectCard
                key={project.id}
                project={project}
                onOpen={() => handleOpen(project)}
                onDelete={() => setDeleteTarget(project)}
              />
            ))}
          </div>
          <Pagination
            page={urlState.page}
            pageSize={urlState.pageSize}
            totalCount={projects.length}
            onPageChange={handlePageChange}
            onPageSizeChange={handlePageSizeChange}
          />
        </>
      )}

      {/* Table View */}
      {projects.length > 0 && view === "table" && (
        <DataTable<PipelineProject>
          columns={tableColumns}
          data={paginated}
          totalCount={projects.length}
          page={urlState.page}
          pageSize={urlState.pageSize}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
          emptyMessage="No pipeline projects found"
          emptyIcon="hub"
          onRowClick={handleOpen}
          renderRowActions={(row) => (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setDeleteTarget(row); }}
              className="p-1.5 text-on-surface-variant hover:text-error hover:bg-error/10 transition-colors"
              aria-label={`Delete ${row.name}`}
            >
              <Icon name="delete" size={16} />
            </button>
          )}
        />
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete Pipeline Project"
        description={`Are you sure you want to delete "${deleteTarget?.name ?? ""}"? This will delete all pipelines within this project. This action cannot be undone.`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        variant="danger"
        onConfirm={() => {
          if (deleteTarget) {
            removeProject(deleteTarget.id);
          }
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
