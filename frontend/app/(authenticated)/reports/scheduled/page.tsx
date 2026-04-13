"use client";

import { useCallback, useMemo } from "react";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { useUrlState } from "@/hooks/use-url-state";
import { reports, type Report } from "@/lib/mock/generators";

const scheduledReports = reports.filter((r) => r.schedule !== null);

const statusMap: Record<string, StatusType> = {
  table: "healthy",
  chart: "running",
  summary: "pending",
  custom: "stopped",
};

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(20),
});

export default function ScheduledReportsPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);

  const paginatedData = useMemo(() => {
    const start = (urlState.page - 1) * urlState.pageSize;
    return scheduledReports.slice(start, start + urlState.pageSize);
  }, [urlState.page, urlState.pageSize]);

  const columns: ColumnDef<Report, unknown>[] = useMemo(
    () => [
      { accessorKey: "name", header: "Report Name" },
      {
        accessorKey: "type",
        header: "Type",
        cell: ({ getValue }) => (
          <span className="px-2 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
            {getValue() as string}
          </span>
        ),
      },
      { accessorKey: "dataset", header: "Dataset" },
      {
        accessorKey: "schedule",
        header: "Schedule",
        cell: ({ getValue }) => (
          <code className="font-mono text-[length:var(--text-label-md)] bg-surface-container-high px-1.5 py-0.5">
            {getValue() as string}
          </code>
        ),
      },
      { accessorKey: "owner", header: "Owner", cell: ({ getValue }) => (getValue() as string).split("@")[0] },
      {
        accessorKey: "lastRunAt",
        header: "Last Run",
        cell: ({ getValue }) => new Date(getValue() as string).toLocaleDateString(),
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
        Scheduled Reports
      </h1>

      <DataTable<Report>
        title="Scheduled Reports"
        columns={columns}
        data={paginatedData}
        totalCount={scheduledReports.length}
        page={urlState.page}
        pageSize={urlState.pageSize}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
        emptyMessage="No scheduled reports"
        emptyIcon="schedule"
      />
    </div>
  );
}
