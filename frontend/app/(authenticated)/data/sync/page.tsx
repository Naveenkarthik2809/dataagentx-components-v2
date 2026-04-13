"use client";

import { useCallback, useMemo } from "react";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { useUrlState } from "@/hooks/use-url-state";
import { sources } from "@/lib/mock/generators";
import { mockId, daysAgo } from "@/lib/mock/generators/helpers";

interface SyncJob {
  id: string;
  sourceName: string;
  schedule: string;
  nextRun: string;
  lastRun: string;
  status: "running" | "completed" | "failed" | "scheduled";
  streams: string[];
  recordsSynced: number;
}

const schedules = ["0 */6 * * *", "0 0 * * *", "*/30 * * * *", "0 2 * * 1", "0 */12 * * *"];
const streamNames = ["users", "orders", "products", "events", "transactions", "sessions"];

const syncJobs: SyncJob[] = Array.from({ length: 24 }, (_, i) => ({
  id: mockId("sjob"),
  sourceName: sources[i % sources.length].name,
  schedule: schedules[i % schedules.length],
  nextRun: new Date(Date.now() + (i + 1) * 3600000).toISOString(),
  lastRun: daysAgo(i % 3),
  status: (["completed", "completed", "running", "failed", "scheduled"] as SyncJob["status"][])[i % 5],
  streams: streamNames.slice(0, 2 + (i % 4)),
  recordsSynced: 10000 + i * 5678,
}));

const statusMap: Record<string, StatusType> = {
  running: "syncing",
  completed: "healthy",
  failed: "failed",
  scheduled: "pending",
};

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(20),
});

export default function SyncPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);

  const paginatedData = useMemo(() => {
    const start = (urlState.page - 1) * urlState.pageSize;
    return syncJobs.slice(start, start + urlState.pageSize);
  }, [urlState.page, urlState.pageSize]);

  const columns: ColumnDef<SyncJob, unknown>[] = useMemo(
    () => [
      { accessorKey: "sourceName", header: "Source" },
      {
        accessorKey: "schedule",
        header: "Schedule (Cron)",
        cell: ({ getValue }) => (
          <code className="font-mono text-[length:var(--text-label-md)] bg-surface-container-high px-1.5 py-0.5">
            {getValue() as string}
          </code>
        ),
      },
      {
        accessorKey: "streams",
        header: "Streams",
        cell: ({ getValue }) => {
          const streams = getValue() as string[];
          return (
            <div className="flex flex-wrap gap-1">
              {streams.map((s) => (
                <span key={s} className="px-1.5 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                  {s}
                </span>
              ))}
            </div>
          );
        },
      },
      {
        accessorKey: "recordsSynced",
        header: "Records",
        cell: ({ getValue }) => (getValue() as number).toLocaleString(),
      },
      {
        accessorKey: "lastRun",
        header: "Last Run",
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
        Sync Configuration
      </h1>

      <DataTable<SyncJob>
        title="Sync Jobs"
        columns={columns}
        data={paginatedData}
        totalCount={syncJobs.length}
        page={urlState.page}
        pageSize={urlState.pageSize}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
        emptyMessage="No sync jobs configured"
        emptyIcon="sync"
      />
    </div>
  );
}
