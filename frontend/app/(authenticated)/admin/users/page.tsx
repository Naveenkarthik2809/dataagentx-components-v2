"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { UserCard } from "@/components/admin/user-card";
import { ViewSwitcher, type ViewMode } from "@/components/pipelines/view-switcher";
import { Pagination } from "@/components/ui/pagination";
import { SearchFilterBar, SelectFilter } from "@/components/ui/search-filter";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { Icon } from "@/components/ui/icon";
import { useUrlState } from "@/hooks/use-url-state";
import { useAdminStore } from "@/stores/admin-store";
import type { User } from "@/lib/mock/generators";

const statusMap: Record<string, StatusType> = { active: "healthy", inactive: "stopped", suspended: "failed" };
const roleColors: Record<string, string> = { admin: "bg-error-container text-on-error-container", editor: "bg-primary text-on-primary", viewer: "bg-surface-container-high text-on-surface-variant" };

const urlSchema = z.object({ page: z.coerce.number().int().positive().default(1), pageSize: z.coerce.number().int().positive().default(12), search: z.string().default(""), role: z.string().default(""), sort: z.string().default("name") });
const roleOptions = [{ label: "Admin", value: "admin" }, { label: "Editor", value: "editor" }, { label: "Viewer", value: "viewer" }];
const sortOptions = [{ label: "Name", value: "name" }, { label: "Role", value: "role" }, { label: "Last Login", value: "login" }];

export default function UsersPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);
  const [view, setView] = useState<ViewMode>("grid");
  const data = useAdminStore((s) => s.data);
  const fetchUsers = useAdminStore((s) => s.fetch);
  const removeUser = useAdminStore((s) => s.remove);

  // Fetch users from backend on mount
  useEffect(() => {
    fetchUsers();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = useMemo(() => {
    let r = [...data];
    if (urlState.search) { const q = urlState.search.toLowerCase(); r = r.filter((u) => u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)); }
    if (urlState.role) r = r.filter((u) => u.role === urlState.role);
    r.sort((a, b) => { switch (urlState.sort) { case "role": return a.role.localeCompare(b.role); case "login": return new Date(b.lastLoginAt).getTime() - new Date(a.lastLoginAt).getTime(); default: return a.name.localeCompare(b.name); } });
    return r;
  }, [data, urlState.search, urlState.role, urlState.sort]);

  const paginated = useMemo(() => { const s = (urlState.page - 1) * urlState.pageSize; return filtered.slice(s, s + urlState.pageSize); }, [filtered, urlState.page, urlState.pageSize]);

  const handleSearchChange = useCallback((search: string) => setUrlState({ search, page: 1 }), [setUrlState]);
  const handleRoleChange = useCallback((role: string) => setUrlState({ role, page: 1 }), [setUrlState]);
  const handleSortChange = useCallback((sort: string) => setUrlState({ sort, page: 1 }), [setUrlState]);
  const handlePageChange = useCallback((page: number) => setUrlState({ page }), [setUrlState]);
  const handlePageSizeChange = useCallback((pageSize: number) => setUrlState({ pageSize, page: 1 }), [setUrlState]);

  const tableColumns: ColumnDef<User, unknown>[] = useMemo(() => [
    { accessorKey: "name", header: "Name" },
    { accessorKey: "email", header: "Email" },
    { accessorKey: "role", header: "Role", cell: ({ getValue }) => { const r = getValue() as string; return <span className={`px-2 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest ${roleColors[r] ?? ""}`}>{r}</span>; } },
    { accessorKey: "lastLoginAt", header: "Last Login", cell: ({ getValue }) => new Date(getValue() as string).toLocaleDateString() },
    { accessorKey: "status", header: "Status", cell: ({ getValue }) => { const s = getValue() as string; return <StatusBadge status={statusMap[s] ?? "pending"} label={s} />; } },
  ], []);

  return (
    <div className="p-[var(--content-padding)]">
      <div className="flex items-end gap-4 mb-8 flex-wrap">
        <div className="flex-1 min-w-0"><SearchFilterBar searchValue={urlState.search} onSearchChange={handleSearchChange} searchPlaceholder="Search users…"><SelectFilter label="Role" value={urlState.role} options={roleOptions} onChange={handleRoleChange} /><SelectFilter label="Sort" value={urlState.sort} options={sortOptions} onChange={handleSortChange} /></SearchFilterBar></div>
        <ViewSwitcher view={view} onChange={setView} />
      </div>

      {view === "grid" ? (
        filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <Icon name="group" size={48} className="text-on-surface-variant/40 mb-4" />
            <h3 className="text-lg font-medium text-on-surface mb-2">No users found</h3>
            <p className="text-sm text-on-surface-variant max-w-md">
              {urlState.search || urlState.role
                ? "No users match your current filters. Try adjusting your search or filter criteria."
                : "No users have been added yet."}
            </p>
          </div>
        ) : (
          <><div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5 4xl:grid-cols-6 gap-8 mb-6">
            {paginated.map((u) => (<UserCard key={u.id} user={u} onOpen={() => {}} onDelete={() => removeUser(u.id)} />))}
          </div><Pagination page={urlState.page} pageSize={urlState.pageSize} totalCount={filtered.length} onPageChange={handlePageChange} onPageSizeChange={handlePageSizeChange} /></>
        )
      ) : (
        <DataTable<User> columns={tableColumns} data={paginated} totalCount={filtered.length} page={urlState.page} pageSize={urlState.pageSize} onPageChange={handlePageChange} onPageSizeChange={handlePageSizeChange} emptyMessage="No users found" emptyIcon="group" renderRowActions={(row) => (<button type="button" onClick={(e) => { e.stopPropagation(); removeUser(row.id); }} className="p-1.5 text-on-surface-variant hover:text-error hover:bg-error/10 transition-colors" aria-label="Delete"><Icon name="delete" size={16} /></button>)} />
      )}
    </div>
  );
}
