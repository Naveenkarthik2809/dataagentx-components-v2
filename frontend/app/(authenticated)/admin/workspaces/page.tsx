"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { WorkspaceCard } from "@/components/admin/workspace-card";
import { ViewSwitcher, type ViewMode } from "@/components/pipelines/view-switcher";
import { Pagination } from "@/components/ui/pagination";
import { SearchFilterBar, SelectFilter } from "@/components/ui/search-filter";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { Icon } from "@/components/ui/icon";
import { useUrlState } from "@/hooks/use-url-state";
import { useWorkspacesStore } from "@/stores/workspaces-store";
import type { Workspace } from "@/lib/mock/generators";

const statusMap: Record<string, StatusType> = { active: "healthy", suspended: "failed" };
const planColors: Record<string, string> = { free: "bg-surface-container-high text-on-surface-variant", pro: "bg-primary text-on-primary", enterprise: "bg-tertiary text-on-primary" };

const urlSchema = z.object({ page: z.coerce.number().int().positive().default(1), pageSize: z.coerce.number().int().positive().default(12), search: z.string().default(""), plan: z.string().default(""), sort: z.string().default("name") });
const planOptions = [{ label: "Free", value: "free" }, { label: "Pro", value: "pro" }, { label: "Enterprise", value: "enterprise" }];
const sortOptions = [{ label: "Name", value: "name" }, { label: "Members", value: "members" }, { label: "Created", value: "created" }];

export default function WorkspacesPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);
  const [view, setView] = useState<ViewMode>("grid");
  const data = useWorkspacesStore((s) => s.data);
  const fetchWorkspaces = useWorkspacesStore((s) => s.fetch);
  const removeWorkspace = useWorkspacesStore((s) => s.remove);

  useEffect(() => {
    fetchWorkspaces();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = useMemo(() => {
    let r = [...data];
    if (urlState.search) { const q = urlState.search.toLowerCase(); r = r.filter((w) => w.name.toLowerCase().includes(q)); }
    if (urlState.plan) r = r.filter((w) => w.plan === urlState.plan);
    r.sort((a, b) => { switch (urlState.sort) { case "members": return b.memberCount - a.memberCount; case "created": return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(); default: return a.name.localeCompare(b.name); } });
    return r;
  }, [data, urlState.search, urlState.plan, urlState.sort]);

  const paginated = useMemo(() => { const s = (urlState.page - 1) * urlState.pageSize; return filtered.slice(s, s + urlState.pageSize); }, [filtered, urlState.page, urlState.pageSize]);

  const handleSearchChange = useCallback((search: string) => setUrlState({ search, page: 1 }), [setUrlState]);
  const handlePlanChange = useCallback((plan: string) => setUrlState({ plan, page: 1 }), [setUrlState]);
  const handleSortChange = useCallback((sort: string) => setUrlState({ sort, page: 1 }), [setUrlState]);
  const handlePageChange = useCallback((page: number) => setUrlState({ page }), [setUrlState]);
  const handlePageSizeChange = useCallback((pageSize: number) => setUrlState({ pageSize, page: 1 }), [setUrlState]);

  const tableColumns: ColumnDef<Workspace, unknown>[] = useMemo(() => [
    { accessorKey: "name", header: "Workspace" },
    { accessorKey: "memberCount", header: "Members" },
    { accessorKey: "plan", header: "Plan", cell: ({ getValue }) => { const p = getValue() as string; return <span className={`px-2 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest ${planColors[p] ?? ""}`}>{p}</span>; } },
    { accessorKey: "owner", header: "Owner", cell: ({ getValue }) => (getValue() as string).split("@")[0] },
    { accessorKey: "createdAt", header: "Created", cell: ({ getValue }) => new Date(getValue() as string).toLocaleDateString() },
    { accessorKey: "status", header: "Status", cell: ({ getValue }) => { const s = getValue() as string; return <StatusBadge status={statusMap[s] ?? "pending"} label={s} />; } },
  ], []);

  return (
    <div className="p-[var(--content-padding)]">
      <div className="flex items-end gap-4 mb-8 flex-wrap">
        <div className="flex-1 min-w-0"><SearchFilterBar searchValue={urlState.search} onSearchChange={handleSearchChange} searchPlaceholder="Search workspaces…"><SelectFilter label="Plan" value={urlState.plan} options={planOptions} onChange={handlePlanChange} /><SelectFilter label="Sort" value={urlState.sort} options={sortOptions} onChange={handleSortChange} /></SearchFilterBar></div>
        <ViewSwitcher view={view} onChange={setView} />
      </div>

      {view === "grid" ? (
        filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <Icon name="workspaces" size={48} className="text-on-surface-variant/40 mb-4" />
            <h3 className="text-lg font-medium text-on-surface mb-2">No workspaces found</h3>
            <p className="text-sm text-on-surface-variant max-w-md">
              {urlState.search || urlState.plan
                ? "No workspaces match your current filters. Try adjusting your search or filter criteria."
                : "No workspaces have been created yet."}
            </p>
          </div>
        ) : (
          <><div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5 4xl:grid-cols-6 gap-8 mb-6">
            {paginated.map((w) => (<WorkspaceCard key={w.id} workspace={w} onOpen={() => {}} onDelete={() => removeWorkspace(w.id)} />))}
          </div><Pagination page={urlState.page} pageSize={urlState.pageSize} totalCount={filtered.length} onPageChange={handlePageChange} onPageSizeChange={handlePageSizeChange} /></>
        )
      ) : (
        <DataTable<Workspace> columns={tableColumns} data={paginated} totalCount={filtered.length} page={urlState.page} pageSize={urlState.pageSize} onPageChange={handlePageChange} onPageSizeChange={handlePageSizeChange} emptyMessage="No workspaces found" emptyIcon="workspaces" renderRowActions={(row) => (<button type="button" onClick={(e) => { e.stopPropagation(); removeWorkspace(row.id); }} className="p-1.5 text-on-surface-variant hover:text-error hover:bg-error/10 transition-colors" aria-label="Delete"><Icon name="delete" size={16} /></button>)} />
      )}
    </div>
  );
}
