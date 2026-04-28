"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { AgentRunCard } from "@/components/agents/agent-run-card";
import { ViewSwitcher, type ViewMode } from "@/components/pipelines/view-switcher";
import { MetricCard } from "@/components/ui/metric-card";
import { Pagination } from "@/components/ui/pagination";
import { SearchFilterBar, SelectFilter } from "@/components/ui/search-filter";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Icon } from "@/components/ui/icon";
import { useUrlState } from "@/hooks/use-url-state";
import { agents } from "@/lib/mock/generators";
import { useAgentRunsStore } from "@/stores/agent-runs-store";
import type { AgentRun } from "@/lib/mock/generators/agents";

const totalRuns = agents.reduce((sum, a) => sum + a.totalRuns, 0);
const avgSuccessRate = Math.round(agents.reduce((sum, a) => sum + a.successRate, 0) / agents.length);
const avgLatency = 245;
const totalTokens = 1_847_320;

const runStatusMap: Record<string, StatusType> = {
  success: "healthy",
  failed: "failed",
  running: "running",
};

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(12),
  search: z.string().default(""),
  status: z.string().default(""),
  sort: z.string().default("newest"),
});

const statusOptions = [
  { label: "Success", value: "success" },
  { label: "Failed", value: "failed" },
  { label: "Running", value: "running" },
];

const sortOptions = [
  { label: "Newest", value: "newest" },
  { label: "Agent Name", value: "name" },
  { label: "Duration", value: "duration" },
];

export default function AgentMonitoringPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);
  const router = useRouter();
  const [view, setView] = useState<ViewMode>("grid");
  const [deleteTarget, setDeleteTarget] = useState<AgentRun | null>(null);
  const runsData = useAgentRunsStore((s) => s.data);
  const removeRun = useAgentRunsStore((s) => s.remove);

  const filteredAndSorted = useMemo(() => {
    let result = [...runsData];
    if (urlState.search) {
      const q = urlState.search.toLowerCase();
      result = result.filter((r) => r.agentName.toLowerCase().includes(q));
    }
    if (urlState.status) {
      result = result.filter((r) => r.status === urlState.status);
    }
    result.sort((a, b) => {
      switch (urlState.sort) {
        case "name":
          return a.agentName.localeCompare(b.agentName);
        case "duration":
          return parseFloat(a.duration) - parseFloat(b.duration);
        default:
          return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
      }
    });
    return result;
  }, [runsData, urlState.search, urlState.status, urlState.sort]);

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

  const tableColumns: ColumnDef<AgentRun, unknown>[] = useMemo(
    () => [
      { accessorKey: "agentName", header: "Agent" },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ getValue }) => {
          const s = getValue() as string;
          return <StatusBadge status={runStatusMap[s] ?? "pending"} label={s} />;
        },
      },
      { accessorKey: "duration", header: "Duration" },
      {
        accessorKey: "tokensUsed",
        header: "Tokens",
        cell: ({ getValue }) => (getValue() as number).toLocaleString(),
      },
      {
        accessorKey: "timestamp",
        header: "Time",
        cell: ({ getValue }) => new Date(getValue() as string).toLocaleString(),
      },
    ],
    [],
  );

  return (
    <div className="p-[var(--content-padding)]">
      <header className="mb-8 max-w-5xl">
        <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface tracking-tight leading-none mb-4">
          Agent Monitoring
        </h1>
        <p className="text-lg text-on-surface-variant font-body max-w-2xl border-l-4 border-primary pl-4">
          Track agent performance, runs, and resource usage in real time.
        </p>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <MetricCard label="Total Runs" value={totalRuns.toLocaleString()} trend="up" trendValue="+8%" sparklineData={[3000, 3500, 4000, 4500, 5000, totalRuns]} />
        <MetricCard label="Success Rate" value={`${avgSuccessRate}%`} trend="up" trendValue="+1.2%" sparklineData={[90, 91, 92, 93, avgSuccessRate]} />
        <MetricCard label="Avg Latency" value={`${avgLatency}ms`} trend="down" trendValue="-15ms" sparklineData={[300, 280, 270, 260, avgLatency]} />
        <MetricCard label="Token Usage" value={totalTokens.toLocaleString()} trend="up" trendValue="+12%" sparklineData={[1200000, 1400000, 1600000, totalTokens]} />
      </div>

      <div className="flex items-end gap-4 mb-8 flex-wrap">
        <div className="flex-1 min-w-0">
          <SearchFilterBar
            searchValue={urlState.search}
            onSearchChange={handleSearchChange}
            searchPlaceholder="Search agent runs…"
          >
            <SelectFilter label="Status" value={urlState.status} options={statusOptions} onChange={handleStatusChange} />
            <SelectFilter label="Sort" value={urlState.sort} options={sortOptions} onChange={handleSortChange} />
          </SearchFilterBar>
        </div>
        <ViewSwitcher view={view} onChange={setView} />
      </div>

      {view === "grid" && (
        <>
          {filteredAndSorted.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-on-surface-variant">
              <Icon name="monitoring" size={48} className="opacity-40" />
              <span className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest">
                No runs match the current criteria
              </span>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5 4xl:grid-cols-6 gap-8 mb-6">
                {paginated.map((run) => (
                  <AgentRunCard
                    key={run.id}
                    run={run}
                    onOpen={() => router.push(`/agents/monitoring/${run.id}`)}
                    onDelete={() => setDeleteTarget(run)}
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
        </>
      )}

      {view === "table" && (
        <DataTable<AgentRun>
          columns={tableColumns}
          data={paginated}
          totalCount={filteredAndSorted.length}
          page={urlState.page}
          pageSize={urlState.pageSize}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
          emptyMessage="No runs found"
          emptyIcon="monitoring"
          renderRowActions={(row) => (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setDeleteTarget(row); }}
              className="p-1.5 text-on-surface-variant hover:text-error hover:bg-error/10 transition-colors"
              aria-label={`Delete ${row.agentName} run`}
            >
              <Icon name="delete" size={16} />
            </button>
          )}
        />
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete Run"
        description={`Are you sure you want to delete this run for "${deleteTarget?.agentName ?? ""}"?`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        variant="danger"
        onConfirm={() => {
          if (deleteTarget) removeRun(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
