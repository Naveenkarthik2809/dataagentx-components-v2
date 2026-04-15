"use client";

import { useCallback, useMemo } from "react";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { Icon } from "@/components/ui/icon";
import { PermissionGate } from "@/components/ui/permission-gate";
import { useUrlState } from "@/hooks/use-url-state";
import { mockId, daysAgo } from "@/lib/mock/generators/helpers";

interface ExportJob {
  id: string;
  name: string;
  format: "CSV" | "JSON" | "Parquet";
  source: string;
  status: "completed" | "running" | "failed" | "queued";
  fileSize: string;
  recordCount: number;
  createdAt: string;
  completedAt: string | null;
}

const formats: ExportJob["format"][] = ["CSV", "JSON", "Parquet"];
const sourceNames = ["users", "orders", "products", "transactions", "events", "sessions"];

const exportJobs: ExportJob[] = Array.from({ length: 24 }, (_, i) => ({
  id: mockId("exp"),
  name: `export_${sourceNames[i % sourceNames.length]}_${formats[i % formats.length].toLowerCase()}`,
  format: formats[i % formats.length],
  source: sourceNames[i % sourceNames.length],
  status: (["completed", "completed", "completed", "running", "failed", "queued"] as ExportJob["status"][])[i % 6],
  fileSize: `${(1.5 + i * 0.8).toFixed(1)} MB`,
  recordCount: 5000 + i * 4321,
  createdAt: daysAgo(i % 14),
  completedAt: i % 6 < 3 ? daysAgo(Math.max(0, (i % 14) - 1)) : null,
}));

const statusMap: Record<string, StatusType> = {
  completed: "healthy",
  running: "running",
  failed: "failed",
  queued: "pending",
};

const formatColors: Record<string, string> = {
  CSV: "bg-primary text-on-primary",
  JSON: "bg-tertiary text-on-primary",
  Parquet: "bg-secondary text-on-primary",
};

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(20),
});

export default function ExportPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);

  const paginatedData = useMemo(() => {
    const start = (urlState.page - 1) * urlState.pageSize;
    return exportJobs.slice(start, start + urlState.pageSize);
  }, [urlState.page, urlState.pageSize]);

  const columns: ColumnDef<ExportJob, unknown>[] = useMemo(
    () => [
      { accessorKey: "name", header: "Export Name" },
      {
        accessorKey: "format",
        header: "Format",
        cell: ({ getValue }) => {
          const f = getValue() as string;
          return (
            <span className={`px-2 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest ${formatColors[f] ?? "bg-surface-container-high text-on-surface-variant"}`}>
              {f}
            </span>
          );
        },
      },
      { accessorKey: "source", header: "Source" },
      {
        accessorKey: "recordCount",
        header: "Records",
        cell: ({ getValue }) => (getValue() as number).toLocaleString(),
      },
      { accessorKey: "fileSize", header: "Size" },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ getValue }) => {
          const s = getValue() as string;
          return <StatusBadge status={statusMap[s] ?? "pending"} label={s} />;
        },
      },
      {
        accessorKey: "createdAt",
        header: "Created",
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

  const renderRowActions = useCallback(
    (row: ExportJob) => (
      <PermissionGate resource="data.export" action="export">
        <button
          type="button"
          disabled={row.status !== "completed"}
          className="p-1.5 text-on-surface-variant hover:text-primary transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
          aria-label={`Download ${row.name}`}
        >
          <Icon name="download" size={18} />
        </button>
      </PermissionGate>
    ),
    [],
  );

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />

      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">
        Export &amp; Delivery
      </h1>

      <DataTable<ExportJob>
        title="Export Jobs"
        columns={columns}
        data={paginatedData}
        totalCount={exportJobs.length}
        page={urlState.page}
        pageSize={urlState.pageSize}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
        renderRowActions={renderRowActions}
        emptyMessage="No export jobs found"
        emptyIcon="file_download"
      />
    </div>
  );
}
