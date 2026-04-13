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
import { users, type User } from "@/lib/mock/generators";

const statusMap: Record<string, StatusType> = {
  active: "healthy",
  inactive: "stopped",
  suspended: "failed",
};

const roleColors: Record<string, string> = {
  admin: "bg-error-container text-on-error-container",
  editor: "bg-primary text-on-primary",
  viewer: "bg-surface-container-high text-on-surface-variant",
};

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(20),
});

export default function UsersPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);

  const paginatedData = useMemo(() => {
    const start = (urlState.page - 1) * urlState.pageSize;
    return users.slice(start, start + urlState.pageSize);
  }, [urlState.page, urlState.pageSize]);

  const columns: ColumnDef<User, unknown>[] = useMemo(
    () => [
      { accessorKey: "name", header: "Name" },
      { accessorKey: "email", header: "Email" },
      {
        accessorKey: "role",
        header: "Role",
        cell: ({ getValue }) => {
          const r = getValue() as string;
          return (
            <span className={`px-2 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest ${roleColors[r] ?? "bg-surface-container-high text-on-surface-variant"}`}>
              {r}
            </span>
          );
        },
      },
      {
        accessorKey: "lastLoginAt",
        header: "Last Login",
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

  const renderRowActions = useCallback(
    (row: User) => (
      <div className="flex items-center gap-1">
        <PermissionGate resource="admin.users" action="edit">
          <button type="button" className="p-1.5 text-on-surface-variant hover:text-primary transition-colors" aria-label={`Edit ${row.name}`}>
            <Icon name="edit" size={18} />
          </button>
        </PermissionGate>
        <PermissionGate resource="admin.users" action="edit">
          <button
            type="button"
            className="p-1.5 text-on-surface-variant hover:text-error transition-colors"
            aria-label={`Deactivate ${row.name}`}
            disabled={row.status !== "active"}
          >
            <Icon name="person_off" size={18} />
          </button>
        </PermissionGate>
      </div>
    ),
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
        User Management
      </h1>

      <DataTable<User>
        title="Users"
        columns={columns}
        data={paginatedData}
        totalCount={users.length}
        page={urlState.page}
        pageSize={urlState.pageSize}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
        renderRowActions={renderRowActions}
        emptyMessage="No users found"
        emptyIcon="group"
      />
    </div>
  );
}
