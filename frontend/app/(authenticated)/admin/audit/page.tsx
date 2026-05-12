"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { AuditCard } from "@/components/admin/audit-card";
import { ViewSwitcher, type ViewMode } from "@/components/pipelines/view-switcher";
import { Pagination } from "@/components/ui/pagination";
import { SearchFilterBar, SelectFilter } from "@/components/ui/search-filter";
import { DataTable } from "@/components/ui/data-table";
import { Icon } from "@/components/ui/icon";
import { useUrlState } from "@/hooks/use-url-state";
import { useAuditLogsStore } from "@/stores/audit-logs-store";
import type { AuditLog } from "@/lib/mock/generators";

const actionColors: Record<string, string> = { create: "bg-tertiary text-on-primary", delete: "bg-error text-on-primary", update: "bg-primary text-on-primary", login: "bg-surface-container-high text-on-surface-variant", logout: "bg-surface-container-high text-on-surface-variant", export: "bg-secondary text-on-primary", execute: "bg-primary text-on-primary" };

const urlSchema = z.object({ page: z.coerce.number().int().positive().default(1), pageSize: z.coerce.number().int().positive().default(12), search: z.string().default(""), action: z.string().default(""), sort: z.string().default("newest") });
const actionOptions = [{ label: "Create", value: "create" }, { label: "Update", value: "update" }, { label: "Delete", value: "delete" }, { label: "Login", value: "login" }, { label: "Export", value: "export" }];
const sortOptions = [{ label: "Newest", value: "newest" }, { label: "User", value: "user" }, { label: "Action", value: "action" }];

export default function AuditPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);
  const [view, setView] = useState<ViewMode>("grid");
  const data = useAuditLogsStore((s) => s.data);
  const fetchAuditLogs = useAuditLogsStore((s) => s.fetch);
  const removeAuditLog = useAuditLogsStore((s) => s.remove);

  useEffect(() => {
    fetchAuditLogs();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = useMemo(() => {
    let r = [...data];
    if (urlState.search) { const q = urlState.search.toLowerCase(); r = r.filter((l) => l.userName.toLowerCase().includes(q) || l.resource.toLowerCase().includes(q) || l.details.toLowerCase().includes(q)); }
    if (urlState.action) r = r.filter((l) => l.action === urlState.action);
    r.sort((a, b) => { switch (urlState.sort) { case "user": return a.userName.localeCompare(b.userName); case "action": return a.action.localeCompare(b.action); default: return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(); } });
    return r;
  }, [data, urlState.search, urlState.action, urlState.sort]);

  const paginated = useMemo(() => { const s = (urlState.page - 1) * urlState.pageSize; return filtered.slice(s, s + urlState.pageSize); }, [filtered, urlState.page, urlState.pageSize]);

  const handleSearchChange = useCallback((search: string) => setUrlState({ search, page: 1 }), [setUrlState]);
  const handleActionChange = useCallback((action: string) => setUrlState({ action, page: 1 }), [setUrlState]);
  const handleSortChange = useCallback((sort: string) => setUrlState({ sort, page: 1 }), [setUrlState]);
  const handlePageChange = useCallback((page: number) => setUrlState({ page }), [setUrlState]);
  const handlePageSizeChange = useCallback((pageSize: number) => setUrlState({ pageSize, page: 1 }), [setUrlState]);

  const tableColumns: ColumnDef<AuditLog, unknown>[] = useMemo(() => [
    { accessorKey: "action", header: "Action", cell: ({ getValue }) => { const a = getValue() as string; return <span className={`px-2 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest ${actionColors[a] ?? ""}`}>{a}</span>; } },
    { accessorKey: "resource", header: "Resource" },
    { accessorKey: "userName", header: "User" },
    { accessorKey: "ipAddress", header: "IP", cell: ({ getValue }) => <code className="font-mono text-[length:var(--text-label-md)]">{getValue() as string}</code> },
    { accessorKey: "details", header: "Details" },
    { accessorKey: "timestamp", header: "Time", cell: ({ getValue }) => new Date(getValue() as string).toLocaleString() },
  ], []);

  return (
    <div className="p-[var(--content-padding)]">
      <div className="flex items-end gap-4 mb-8 flex-wrap">
        <div className="flex-1 min-w-0"><SearchFilterBar searchValue={urlState.search} onSearchChange={handleSearchChange} searchPlaceholder="Search audit logs…"><SelectFilter label="Action" value={urlState.action} options={actionOptions} onChange={handleActionChange} /><SelectFilter label="Sort" value={urlState.sort} options={sortOptions} onChange={handleSortChange} /></SearchFilterBar></div>
        <ViewSwitcher view={view} onChange={setView} />
      </div>

      {view === "grid" ? (
        filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <Icon name="history" size={48} className="text-on-surface-variant/40 mb-4" />
            <h3 className="text-lg font-medium text-on-surface mb-2">No audit logs found</h3>
            <p className="text-sm text-on-surface-variant max-w-md">
              {urlState.search || urlState.action
                ? "No logs match your current filters. Try adjusting your search or filter criteria."
                : "No audit activity has been recorded yet."}
            </p>
          </div>
        ) : (
          <><div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5 4xl:grid-cols-6 gap-8 mb-6">
            {paginated.map((l) => (<AuditCard key={l.id} log={l} onOpen={() => {}} onDelete={() => removeAuditLog(l.id)} />))}
          </div><Pagination page={urlState.page} pageSize={urlState.pageSize} totalCount={filtered.length} onPageChange={handlePageChange} onPageSizeChange={handlePageSizeChange} /></>
        )
      ) : (
        <DataTable<AuditLog> columns={tableColumns} data={paginated} totalCount={filtered.length} page={urlState.page} pageSize={urlState.pageSize} onPageChange={handlePageChange} onPageSizeChange={handlePageSizeChange} emptyMessage="No audit logs" emptyIcon="history" renderRowActions={(row) => (<button type="button" onClick={(e) => { e.stopPropagation(); removeAuditLog(row.id); }} className="p-1.5 text-on-surface-variant hover:text-error hover:bg-error/10 transition-colors" aria-label="Delete"><Icon name="delete" size={16} /></button>)} />
      )}
    </div>
  );
}
