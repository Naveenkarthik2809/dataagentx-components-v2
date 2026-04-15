"use client";

import { useCallback, useMemo } from "react";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { DataTable } from "@/components/ui/data-table";
import { useUrlState } from "@/hooks/use-url-state";
import { auditLogs, type AuditLog } from "@/lib/mock/generators";

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(20),
});

const actionColors: Record<string, string> = {
  create: "bg-tertiary text-on-primary",
  delete: "bg-error text-on-primary",
  update: "bg-primary text-on-primary",
  login: "bg-surface-container-high text-on-surface-variant",
  logout: "bg-surface-container-high text-on-surface-variant",
  export: "bg-secondary text-on-primary",
  execute: "bg-primary text-on-primary",
};

export default function AuditPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);

  const paginatedData = useMemo(() => {
    const start = (urlState.page - 1) * urlState.pageSize;
    return auditLogs.slice(start, start + urlState.pageSize);
  }, [urlState.page, urlState.pageSize]);

  const columns: ColumnDef<AuditLog, unknown>[] = useMemo(
    () => [
      {
        accessorKey: "action",
        header: "Action",
        cell: ({ getValue }) => {
          const a = getValue() as string;
          return (
            <span className={`px-2 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest ${actionColors[a] ?? "bg-surface-container-high text-on-surface-variant"}`}>
              {a}
            </span>
          );
        },
      },
      { accessorKey: "resource", header: "Resource" },
      { accessorKey: "userName", header: "User" },
      { accessorKey: "ipAddress", header: "IP Address", cell: ({ getValue }) => <code className="font-mono text-[length:var(--text-label-md)]">{getValue() as string}</code> },
      { accessorKey: "details", header: "Details" },
      {
        accessorKey: "timestamp",
        header: "Timestamp",
        cell: ({ getValue }) => new Date(getValue() as string).toLocaleString(),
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
        Audit Logs
      </h1>

      <DataTable<AuditLog>
        title="Audit Trail"
        columns={columns}
        data={paginatedData}
        totalCount={auditLogs.length}
        page={urlState.page}
        pageSize={urlState.pageSize}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
        emptyMessage="No audit logs"
        emptyIcon="history"
      />
    </div>
  );
}
