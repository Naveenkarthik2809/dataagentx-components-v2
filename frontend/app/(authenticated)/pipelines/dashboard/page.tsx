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
  sort: z.string().default("created_at"),
});

const statusOptions = [
  { label: "Active", value: "active" },
  { label: "Draft", value: "draft" },
  { label: "Archived", value: "archived" },
];

const sortOptions = [
  { label: "Name", value: "name" },
  { label: "Environment", value: "environment" },
  { label: "Recently updated", value: "updated_at" },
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

  useEffect(() => {
    fetchProjects({
      search: urlState.search || undefined,
      status: urlState.status || undefined,
      sort: urlState.sort || undefined,
      order: urlState.sort === "updated_at" || urlState.sort === "created_at" ? "desc" : "asc",
      page: urlState.page,
      pageSize: urlState.pageSize,
    });
  }, [urlState.search, urlState.status, urlState.sort, urlState.page, urlState.pageSize]); // eslint-disable-line react-hooks/exhaustive-deps

  const paginated = useMemo(() => projects, [projects]);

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
    router.push(`/pipelines/builder?mode=canvas&projectId=${project.id}`);
  };

  const tableColumns: ColumnDef<PipelineProject, unknown>[] = useMemo(
    () => [
      {
        accessorKey: "name",
        header: "Project",
        cell: ({ row }) => (
          <div>
            <span className="font-medium text-on-surface">{row.original.name}</span>
            {row.original.description && (
              <p className="text-xs text-on-surface-variant mt-0.5 truncate max-w-[300px]">{row.original.description}</p>
            )}
          </div>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ getValue }) => {
          const s = getValue() as string;
          return <StatusBadge status={statusMap[s] ?? "pending"} label={s} />;
        },
      },
      {
        accessorKey: "environment",
        header: "Env",
        cell: ({ getValue }) => (
          <span className="text-xs font-medium uppercase tracking-wide text-on-surface-variant">
            {getValue() as string}
          </span>
        ),
      },
      {
        accessorKey: "tags",
        header: "Tags",
        cell: ({ getValue }) => {
          const tags = getValue() as string[];
          return tags.length > 0
            ? <span className="text-xs text-on-surface-variant">{tags.slice(0, 3).join(", ")}</span>
            : <span className="text-xs text-on-surface-variant/40">—</span>;
        },
      },
      {
        accessorKey: "updated_at",
        header: "Updated",
        cell: ({ getValue }) =>
          <span className="text-xs text-on-surface-variant">
            {new Date(getValue() as string).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
          </span>,
      },
    ],
    [],
  );

  return (
    <div className="p-[var(--content-padding)] min-h-[calc(100vh-var(--topbar-height))] flex flex-col">
      {/* Page header */}
      <div className="mb-8">
        <h1 className="font-headline text-xl font-semibold text-on-surface tracking-tight">
          Projects
        </h1>
        <p className="text-sm text-on-surface-variant mt-1">
          {projects.length > 0
            ? `${projects.length} pipeline project${projects.length !== 1 ? "s" : ""}`
            : "Manage your data pipeline projects"}
        </p>
      </div>

      {/* Toolbar: Search + Filters + View toggle */}
      <div className="flex items-center justify-between gap-4 mb-6 flex-wrap">
        <SearchFilterBar
          searchValue={urlState.search}
          onSearchChange={handleSearchChange}
          searchPlaceholder="Search projects…"
        >
          <SelectFilter label="Status" value={urlState.status} options={statusOptions} onChange={handleStatusChange} />
          <SelectFilter label="Sort" value={urlState.sort} options={sortOptions} onChange={handleSortChange} />
        </SearchFilterBar>
        <ViewSwitcher view={view} onChange={setView} />
      </div>

      {/* Loading skeleton */}
      {loading && projects.length === 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 animate-pulse">
              <div className="h-4 bg-surface-container-high rounded w-3/4 mb-3" />
              <div className="h-3 bg-surface-container-low rounded w-full mb-2" />
              <div className="h-3 bg-surface-container-low rounded w-1/2" />
              <div className="flex gap-2 mt-4 pt-3 border-t border-outline-variant">
                <div className="h-4 bg-surface-container-low rounded w-10" />
                <div className="h-4 bg-surface-container-low rounded w-8" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {projects.length === 0 && !loading && (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="w-12 h-12 rounded-full bg-surface-container-low flex items-center justify-center mb-4">
            <Icon name="folder_open" size={24} className="text-on-surface-variant/50" />
          </div>
          <h3 className="text-sm font-medium text-on-surface mb-1">No projects found</h3>
          <p className="text-xs text-on-surface-variant max-w-xs">
            {urlState.search || urlState.status
              ? "Try adjusting your search or filters."
              : "Create your first pipeline project to get started."}
          </p>
        </div>
      )}

      {/* Grid View */}
      {projects.length > 0 && view === "grid" && (
        <div className="flex flex-col flex-1">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4 mb-4">
            {paginated.map((project) => (
              <PipelineProjectCard
                key={project.id}
                project={project}
                onOpen={() => handleOpen(project)}
                onDelete={() => setDeleteTarget(project)}
              />
            ))}
          </div>
          <div className="mt-auto pt-4">
            <Pagination
              page={urlState.page}
              pageSize={urlState.pageSize}
              totalCount={projects.length}
              onPageChange={handlePageChange}
              onPageSizeChange={handlePageSizeChange}
            />
          </div>
        </div>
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
          emptyIcon="folder_open"
          onRowClick={handleOpen}
          renderRowActions={(row) => (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setDeleteTarget(row); }}
              className="p-1.5 rounded text-on-surface-variant/50 hover:text-error hover:bg-error/8 transition-colors opacity-0 group-hover:opacity-100"
              aria-label={`Delete ${row.name}`}
            >
              <Icon name="delete" size={14} />
            </button>
          )}
        />
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete project"
        description={`This will permanently delete "${deleteTarget?.name ?? ""}" and all its pipelines. This cannot be undone.`}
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
