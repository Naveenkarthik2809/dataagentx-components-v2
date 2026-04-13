"use client";

import { useCallback, useMemo } from "react";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { useUrlState } from "@/hooks/use-url-state";
import { pipelines } from "@/lib/mock/generators";
import { mockId, daysAgo } from "@/lib/mock/generators/helpers";

interface ScheduleEntry {
  id: string;
  pipelineName: string;
  cron: string;
  nextRun: string;
  lastRun: string;
  status: "active" | "paused" | "disabled";
  runCount: number;
}

const scheduleHistory: ScheduleEntry[] = pipelines.map((p, i) => ({
  id: mockId("sched"),
  pipelineName: p.name,
  cron: p.schedule,
  nextRun: new Date(Date.now() + (i + 1) * 3600000).toISOString(),
  lastRun: daysAgo(i % 3),
  status: (["active", "active", "active", "paused", "disabled"] as ScheduleEntry["status"][])[i % 5],
  runCount: 10 + i * 7,
}));

const statusMap: Record<string, StatusType> = {
  active: "healthy",
  paused: "stopped",
  disabled: "pending",
};

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(20),
});

export default function SchedulingPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);

  const paginatedData = useMemo(() => {
    const start = (urlState.page - 1) * urlState.pageSize;
    return scheduleHistory.slice(start, start + urlState.pageSize);
  }, [urlState.page, urlState.pageSize]);

  const columns: ColumnDef<ScheduleEntry, unknown>[] = useMemo(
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

  const handlePageChange = useCallback((page: number) => setUrlState({ page }), [setUrlState]);
  const handlePageSizeChange = useCallback(
    (pageSize: number) => setUrlState({ pageSize, page: 1 }),
    [setUrlState],
  );

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">
        Scheduling &amp; Triggers
      </h1>
      <DataTable<ScheduleEntry>
        title="Schedule History"
        columns={columns}
        data={paginatedData}
        totalCount={scheduleHistory.length}
        page={urlState.page}
        pageSize={urlState.pageSize}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
        emptyMessage="No schedules configured"
        emptyIcon="schedule"
      />
    </div>
  );
}
