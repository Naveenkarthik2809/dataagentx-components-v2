"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { PipelineCard } from "@/components/pipelines/pipeline-card";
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
import type { Pipeline } from "@/lib/mock/generators/pipelines";

const statusMap: Record<string, StatusType> = {
  active: "healthy",
  paused: "stopped",
  failed: "failed",
  draft: "pending",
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
  { label: "Paused", value: "paused" },
  { label: "Failed", value: "failed" },
  { label: "Draft", value: "draft" },
];

const sortOptions = [
  { label: "Name", value: "name" },
  { label: "Success Rate", value: "successRate" },
  { label: "Last Run", value: "lastRun" },
];

export default function PipelinesDashboardPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);
  const [view, setView] = useState<ViewMode>("grid");
  const [deleteTarget, setDeleteTarget] = useState<Pipeline | null>(null);
  const router = useRouter();
  const listingPipelines = usePipelineListingStore((s) => s.pipelines);
  const fetchPipelines = usePipelineListingStore((s) => s.fetchPipelines);
  const getAllPipelines = usePipelineListingStore((s) => s.getAllPipelines);
  const removePipeline = usePipelineListingStore((s) => s.removePipeline);
  const loading = usePipelineListingStore((s) => s.loading);
  const builderPipelines = usePipelineBuilderStore((s) => s.pipelines);
  const allPipelines = useMemo(() => getAllPipelines(), [listingPipelines, builderPipelines, getAllPipelines]);

  // Fetch pipelines from backend on mount
  useEffect(() => {
    fetchPipelines();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const filteredAndSorted = useMemo(() => {
    let result = [...allPipelines];
    if (urlState.search) {
      const q = urlState.search.toLowerCase();
      result = result.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q),
      );
    }
    if (urlState.status) {
      result = result.filter((p) => p.status === urlState.status);
    }
    result.sort((a, b) => {
      switch (urlState.sort) {
        case "successRate":
          return b.successRate - a.successRate;
        case "lastRun":
          return new Date(b.lastRunAt).getTime() - new Date(a.lastRunAt).getTime();
        default:
          return a.name.localeCompare(b.name);
      }
    });
    return result;
  }, [allPipelines, urlState.search, urlState.status, urlState.sort]);

  const paginated = useMemo(() => {
    const start = (urlState.page - 1) * urlState.pageSize;
    return filteredAndSorted.slice(start, start + urlState.pageSize);
  }, [filteredAndSorted, urlState.page, urlState.pageSize]);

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

  const handleOpen = (pipeline: Pipeline) => {
    // Open the pipeline in the builder
    usePipelineBuilderStore.getState().openPipeline(pipeline.id);
    router.push("/pipelines/builder?mode=canvas");
  };

  const tableColumns: ColumnDef<Pipeline, unknown>[] = useMemo(
    () => [
      { accessorKey: "name", header: "Pipeline" },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ getValue }) => {
          const s = getValue() as string;
          return <StatusBadge status={statusMap[s] ?? "pending"} label={s} />;
        },
      },
      { accessorKey: "schedule", header: "Schedule" },
      {
        accessorKey: "successRate",
        header: "Success Rate",
        cell: ({ getValue }) => `${getValue()}%`,
      },
      { accessorKey: "avgDuration", header: "Avg Duration" },
      {
        accessorKey: "lastRunAt",
        header: "Last Run",
        cell: ({ getValue }) =>
          new Date(getValue() as string).toLocaleDateString(),
      },
      { accessorKey: "owner", header: "Owner" },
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
            searchPlaceholder="Search pipelines…"
          >
            <SelectFilter label="Status" value={urlState.status} options={statusOptions} onChange={handleStatusChange} />
            <SelectFilter label="Sort" value={urlState.sort} options={sortOptions} onChange={handleSortChange} />
          </SearchFilterBar>
        </div>
        <ViewSwitcher view={view} onChange={setView} />
      </div>

      {/* Empty State */}
      {filteredAndSorted.length === 0 && (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <Icon name="hub" size={48} className="text-on-surface-variant/40 mb-4" />
          <h3 className="text-lg font-medium text-on-surface mb-2">No pipelines found</h3>
          <p className="text-sm text-on-surface-variant max-w-md">
            {urlState.search || urlState.status
              ? "No pipelines match your current filters. Try adjusting your search or filter criteria."
              : "Get started by creating your first pipeline."}
          </p>
        </div>
      )}

      {/* Grid View */}
      {filteredAndSorted.length > 0 && view === "grid" && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5 4xl:grid-cols-6 gap-8 mb-6">
            {paginated.map((pipeline) => (
              <PipelineCard
                key={pipeline.id}
                pipeline={pipeline}
                onOpen={() => handleOpen(pipeline)}
                onDelete={() => setDeleteTarget(pipeline)}
              />
            ))}
          </div>
          <Pagination
            page={urlState.page}
            pageSize={urlState.pageSize}
            totalCount={filteredAndSorted.length}
            onPageChange={handlePageChange}
            onPageSizeChange={handlePageSizeChange}
          />
        </>
      )}

      {/* Table View */}
      {filteredAndSorted.length > 0 && view === "table" && (
        <DataTable<Pipeline>
          columns={tableColumns}
          data={paginated}
          totalCount={filteredAndSorted.length}
          page={urlState.page}
          pageSize={urlState.pageSize}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
          emptyMessage="No pipelines found"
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
        title="Delete Pipeline"
        description={`Are you sure you want to delete "${deleteTarget?.name ?? ""}"? This action cannot be undone.`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        variant="danger"
        onConfirm={() => {
          if (deleteTarget) {
            removePipeline(deleteTarget.id);
            usePipelineBuilderStore.getState().deletePipeline(deleteTarget.id);
          }
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
