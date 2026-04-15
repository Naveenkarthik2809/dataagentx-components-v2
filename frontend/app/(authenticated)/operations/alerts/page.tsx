"use client";

import { useCallback, useMemo } from "react";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { useUrlState } from "@/hooks/use-url-state";
import { alerts, type Alert } from "@/lib/mock/generators";

const statusMap: Record<string, StatusType> = {
  open: "failed",
  acknowledged: "syncing",
  resolved: "healthy",
};

const severityColors: Record<string, string> = {
  critical: "bg-error text-on-primary",
  warning: "bg-primary text-on-primary",
  info: "bg-surface-container-high text-on-surface-variant",
};

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(20),
});

export default function AlertsPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);

  const paginatedData = useMemo(() => {
    const start = (urlState.page - 1) * urlState.pageSize;
    return alerts.slice(start, start + urlState.pageSize);
  }, [urlState.page, urlState.pageSize]);

  const columns: ColumnDef<Alert, unknown>[] = useMemo(
    () => [
      { accessorKey: "title", header: "Alert" },
      {
        accessorKey: "severity",
        header: "Severity",
        cell: ({ getValue }) => {
          const s = getValue() as string;
          return (
            <span className={`px-2 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest ${severityColors[s] ?? "bg-surface-container-high text-on-surface-variant"}`}>
              {s}
            </span>
          );
        },
      },
      { accessorKey: "source", header: "Source" },
      {
        accessorKey: "createdAt",
        header: "Created",
        cell: ({ getValue }) => new Date(getValue() as string).toLocaleDateString(),
      },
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
        Alerts &amp; Incidents
      </h1>

      <DataTable<Alert>
        title="Alerts"
        columns={columns}
        data={paginatedData}
        totalCount={alerts.length}
        page={urlState.page}
        pageSize={urlState.pageSize}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
        emptyMessage="No alerts"
        emptyIcon="notifications"
      />
    </div>
  );
}
