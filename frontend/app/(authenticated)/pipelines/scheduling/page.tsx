"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { ScheduleCard, type ScheduleEntry } from "@/components/pipelines/schedule-card";
import { ViewSwitcher, type ViewMode } from "@/components/pipelines/view-switcher";
import { Pagination } from "@/components/ui/pagination";
import { SearchFilterBar, SelectFilter } from "@/components/ui/search-filter";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Icon } from "@/components/ui/icon";
import { useUrlState } from "@/hooks/use-url-state";
import { usePipelinesStore } from "@/stores/pipelines-store";

const initialSchedules: ScheduleEntry[] = [];

const statusMap: Record<string, StatusType> = {
  active: "healthy",
  paused: "stopped",
  disabled: "pending",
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
  { label: "Disabled", value: "disabled" },
];

const sortOptions = [
  { label: "Name", value: "name" },
  { label: "Run Count", value: "runCount" },
  { label: "Next Run", value: "nextRun" },
];

export default function SchedulingPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);
  const [view, setView] = useState<ViewMode>("grid");
  const [deleteTarget, setDeleteTarget] = useState<ScheduleEntry | null>(null);
  const pipelinesData = usePipelinesStore((s) => s.data);
  const fetchPipelines = usePipelinesStore((s) => s.fetch);

  // Fetch pipelines from backend on mount
  useEffect(() => {
    fetchPipelines();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Derive schedules from pipeline data
  const schedules: ScheduleEntry[] = useMemo(() =>
    pipelinesData.map((p, i) => ({
      id: p.id,
      pipelineName: p.name,
      cron: p.schedule ?? "0 * * * *",
      nextRun: new Date(Date.now() + (i + 1) * 3600000).toISOString(),
      lastRun: p.lastRunAt ?? new Date().toISOString(),
      status: (p.status === "ACTIVE" ? "active" : p.status === "DRAFT" ? "paused" : "disabled") as ScheduleEntry["status"],
      runCount: Math.round(p.successRate ?? 0),
    })),
    [pipelinesData],
  );

  const filteredAndSorted = useMemo(() => {
    let result = [...schedules];
    if (urlState.search) {
      const q = urlState.search.toLowerCase();
      result = result.filter((s) => s.pipelineName.toLowerCase().includes(q));
    }
    if (urlState.status) {
      result = result.filter((s) => s.status === urlState.status);
    }
    result.sort((a, b) => {
      switch (urlState.sort) {
        case "runCount":
          return b.runCount - a.runCount;
        case "nextRun":
          return new Date(a.nextRun).getTime() - new Date(b.nextRun).getTime();
        default:
          return a.pipelineName.localeCompare(b.pipelineName);
      }
    });
    return result;
  }, [schedules, urlState.search, urlState.status, urlState.sort]);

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

  const handleDelete = (entry: ScheduleEntry) => {
    // Delete the pipeline from the backend via the store
    usePipelinesStore.getState().remove(entry.id);
    setDeleteTarget(null);
  };

  const tableColumns: ColumnDef<ScheduleEntry, unknown>[] = useMemo(
    () => [
      { accessorKey: "pipelineName", header: "Pipeline" },
      {
        accessorKey: "cron",
        header: "Cron Expression",
        cell: ({ getValue }) => (
          <code className="font-mono text-[length:var(--text-label-md)] bg-surface-container-high px-1.5 py-0.5">
            {getValue() as string}
          </code>
        ),
      },
      {
        accessorKey: "nextRun",
        header: "Next Run",
        cell: ({ getValue }) => new Date(getValue() as string).toLocaleString(),
      },
      {
        accessorKey: "lastRun",
        header: "Last Run",
        cell: ({ getValue }) => new Date(getValue() as string).toLocaleDateString(),
      },
      { accessorKey: "runCount", header: "Total Runs" },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ getValue }) => {
          const s = getValue() as string;
          return <StatusBadge status={statusMap[s] ?? "pending"} label={s} />;
        },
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
            searchPlaceholder="Search schedules…"
          >
            <SelectFilter label="Status" value={urlState.status} options={statusOptions} onChange={handleStatusChange} />
            <SelectFilter label="Sort" value={urlState.sort} options={sortOptions} onChange={handleSortChange} />
          </SearchFilterBar>
        </div>
        <ViewSwitcher view={view} onChange={setView} />
      </div>

      {/* Grid View */}
      {view === "grid" && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5 4xl:grid-cols-6 gap-8 mb-6">
            {paginated.map((schedule) => (
              <ScheduleCard
                key={schedule.id}
                schedule={schedule}
                onOpen={() => {}}
                onDelete={() => setDeleteTarget(schedule)}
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
      {view === "table" && (
        <DataTable<ScheduleEntry>
          columns={tableColumns}
          data={paginated}
          totalCount={filteredAndSorted.length}
          page={urlState.page}
          pageSize={urlState.pageSize}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
          emptyMessage="No schedules configured"
          emptyIcon="schedule"
          renderRowActions={(row) => (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setDeleteTarget(row); }}
              className="p-1.5 text-on-surface-variant hover:text-error hover:bg-error/10 transition-colors"
              aria-label={`Delete ${row.pipelineName}`}
            >
              <Icon name="delete" size={16} />
            </button>
          )}
        />
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete Schedule"
        description={`Are you sure you want to delete the schedule for "${deleteTarget?.pipelineName ?? ""}"? This action cannot be undone.`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        variant="danger"
        onConfirm={() => {
          if (deleteTarget) handleDelete(deleteTarget);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
