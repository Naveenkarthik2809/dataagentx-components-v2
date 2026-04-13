"use client";

import { useCallback, useMemo } from "react";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { useUrlState } from "@/hooks/use-url-state";
import { workspaces, type Workspace } from "@/lib/mock/generators";

const statusMap: Record<string, StatusType> = {
  active: "healthy",
  suspended: "failed",
};

const planColors: Record<string, string> = {
  free: "bg-surface-container-high text-on-surface-variant",
  pro: "bg-primary text-on-primary",
  enterprise: "bg-tertiary text-on-primary",
};

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(20),
});

export default function WorkspacesPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);

  const paginatedData = useMemo(() => {
    const start = (urlState.page - 1) * urlState.pageSize;
    return workspaces.slice(start, start + urlState.pageSize);
  }, [urlState.page, urlState.pageSize]);

  const columns: ColumnDef<Workspace, unknown>[] = useMemo(
    () => [
      { accessorKey: "name", header: "Workspace" },
      { accessorKey: "memberCount", header: "Members" },
      {
        accessorKey: "plan",
        header: "Plan",
        cell: ({ getValue }) => {
          const p = getValue() as string;
          return (
            <span className={`px-2 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest ${planColors[p] ?? "bg-surface-container-high text-on-surface-variant"}`}>
              {p}
            </span>
          );
        },
      },
      { accessorKey: "owner", header: "Owner", cell: ({ getValue }) => (getValue() as string).split("@")[0] },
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
        Workspace Management
      </h1>

      <DataTable<Workspace>
        title="Workspaces"
        columns={columns}
        data={paginatedData}
        totalCount={workspaces.length}
        page={urlState.page}
        pageSize={urlState.pageSize}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
        emptyMessage="No workspaces found"
        emptyIcon="workspaces"
      />
    </div>
  );
}
