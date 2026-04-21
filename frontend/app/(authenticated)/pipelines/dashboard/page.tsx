"use client";

import { useCallback, useMemo, useState } from "react";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { MetricCard } from "@/components/ui/metric-card";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { Icon } from "@/components/ui/icon";
import { useUrlState } from "@/hooks/use-url-state";
import { pipelines, pipelineRuns } from "@/lib/mock/generators";

const statusMap: Record<string, StatusType> = {
  success: "healthy",
  failed: "failed",
  running: "running",
  cancelled: "stopped",
};

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(20),
});

export default function PipelinesDashboardPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);

  const totalPipelines = pipelines.length;
  const activeRuns = pipelineRuns.filter((r) => r.status === "running").length;
  const successRate = Math.round(
    (pipelineRuns.filter((r) => r.status === "success").length / pipelineRuns.length) * 100,
  );
  const avgDurationMin = Math.round(
    pipelineRuns.reduce((sum, r) => sum + parseInt(r.duration), 0) / pipelineRuns.length,
  );

  const paginatedData = useMemo(() => {
    const start = (urlState.page - 1) * urlState.pageSize;
    return pipelineRuns.slice(start, start + urlState.pageSize);
  }, [urlState.page, urlState.pageSize]);

  const columns: ColumnDef<(typeof pipelineRuns)[number], unknown>[] = useMemo(
    () => [
      { accessorKey: "pipelineName", header: "Pipeline" },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ getValue }) => {
          const s = getValue() as string;
          return <StatusBadge status={statusMap[s] ?? "pending"} label={s} />;
        },
      },
      {
        accessorKey: "startedAt",
        header: "Started",
        cell: ({ getValue }) => new Date(getValue() as string).toLocaleString(),
      },
      { accessorKey: "duration", header: "Duration" },
      {
        accessorKey: "recordsProcessed",
        header: "Records",
        cell: ({ getValue }) => (getValue() as number).toLocaleString(),
      },
      {
        accessorKey: "triggeredBy",
        header: "Trigger",
        cell: ({ getValue }) => (
          <span className="px-2 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
            {getValue() as string}
          </span>
        ),
      },
    ],
    [],
  );

  const handlePageChange = useCallback((page: number) => setUrlState({ page }), [setUrlState]);
  const handlePageSizeChange = useCallback(
    (pageSize: number) => setUrlState({ pageSize, page: 1 }),
    [setUrlState],
  );

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-8">
        Pipeline Dashboard
      </h1>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <MetricCard
          label="Total Pipelines"
          value={totalPipelines}
          trend="up"
          trendValue="+3"
          sparklineData={[15, 17, 18, 19, 20, totalPipelines]}
        />
        <MetricCard
          label="Active Runs"
          value={activeRuns}
          trend="neutral"
          sparklineData={[2, 3, 4, 3, 2, activeRuns]}
        />
        <MetricCard
          label="Success Rate"
          value={`${successRate}%`}
          trend="up"
          trendValue="+2%"
          sparklineData={[88, 90, 91, 92, 93, successRate]}
        />
        <MetricCard
          label="Avg Duration"
          value={`${avgDurationMin}m`}
          trend="down"
          trendValue="-0.5m"
          sparklineData={[6, 5.5, 5, 4.8, 4.5, avgDurationMin]}
        />
      </div>

      {/* Pipeline Runs Table */}
      <DataTable
        title="Pipeline Runs"
        columns={columns}
        data={paginatedData}
        totalCount={pipelineRuns.length}
        page={urlState.page}
        pageSize={urlState.pageSize}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
        emptyMessage="No pipeline runs found"
        emptyIcon="history"
      />
    </div>
  );
}
