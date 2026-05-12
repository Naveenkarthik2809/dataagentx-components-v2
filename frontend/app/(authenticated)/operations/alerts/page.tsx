"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { AlertCard } from "@/components/operations/alert-card";
import { ViewSwitcher, type ViewMode } from "@/components/pipelines/view-switcher";
import { Pagination } from "@/components/ui/pagination";
import { SearchFilterBar, SelectFilter } from "@/components/ui/search-filter";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { Icon } from "@/components/ui/icon";
import { useUrlState } from "@/hooks/use-url-state";
import { useOperationsStore } from "@/stores/operations-store";
import type { Alert } from "@/lib/mock/generators";

const statusMap: Record<string, StatusType> = { open: "failed", acknowledged: "syncing", resolved: "healthy" };
const severityColors: Record<string, string> = { critical: "bg-error text-on-primary", warning: "bg-primary text-on-primary", info: "bg-surface-container-high text-on-surface-variant" };

const urlSchema = z.object({ page: z.coerce.number().int().positive().default(1), pageSize: z.coerce.number().int().positive().default(12), search: z.string().default(""), status: z.string().default(""), sort: z.string().default("newest") });
const statusOptions = [{ label: "Open", value: "open" }, { label: "Acknowledged", value: "acknowledged" }, { label: "Resolved", value: "resolved" }];
const sortOptions = [{ label: "Newest", value: "newest" }, { label: "Severity", value: "severity" }, { label: "Title", value: "title" }];

export default function AlertsPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);
  const [view, setView] = useState<ViewMode>("grid");
  const data = useOperationsStore((s) => s.data);
  const fetchAlerts = useOperationsStore((s) => s.fetch);
  const removeAlert = useOperationsStore((s) => s.remove);

  // Fetch alerts from backend on mount
  useEffect(() => {
    fetchAlerts();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = useMemo(() => {
    let r = [...data];
    if (urlState.search) { const q = urlState.search.toLowerCase(); r = r.filter((a) => a.title.toLowerCase().includes(q) || a.source.toLowerCase().includes(q)); }
    if (urlState.status) r = r.filter((a) => a.status === urlState.status);
    r.sort((a, b) => { switch (urlState.sort) { case "severity": const o: Record<string, number> = { critical: 0, warning: 1, info: 2 }; return (o[a.severity] ?? 3) - (o[b.severity] ?? 3); case "title": return a.title.localeCompare(b.title); default: return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(); } });
    return r;
  }, [data, urlState.search, urlState.status, urlState.sort]);

  const paginated = useMemo(() => { const s = (urlState.page - 1) * urlState.pageSize; return filtered.slice(s, s + urlState.pageSize); }, [filtered, urlState.page, urlState.pageSize]);

  const handleSearchChange = useCallback((search: string) => setUrlState({ search, page: 1 }), [setUrlState]);
  const handleStatusChange = useCallback((status: string) => setUrlState({ status, page: 1 }), [setUrlState]);
  const handleSortChange = useCallback((sort: string) => setUrlState({ sort, page: 1 }), [setUrlState]);
  const handlePageChange = useCallback((page: number) => setUrlState({ page }), [setUrlState]);
  const handlePageSizeChange = useCallback((pageSize: number) => setUrlState({ pageSize, page: 1 }), [setUrlState]);

  const tableColumns: ColumnDef<Alert, unknown>[] = useMemo(() => [
    { accessorKey: "title", header: "Alert" },
    { accessorKey: "severity", header: "Severity", cell: ({ getValue }) => { const s = getValue() as string; return <span className={`px-2 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest ${severityColors[s] ?? ""}`}>{s}</span>; } },
    { accessorKey: "source", header: "Source" },
    { accessorKey: "createdAt", header: "Created", cell: ({ getValue }) => new Date(getValue() as string).toLocaleDateString() },
    { accessorKey: "status", header: "Status", cell: ({ getValue }) => { const s = getValue() as string; return <StatusBadge status={statusMap[s] ?? "pending"} label={s} />; } },
  ], []);

  return (
    <div className="p-[var(--content-padding)]">
      <div className="flex items-end gap-4 mb-8 flex-wrap">
        <div className="flex-1 min-w-0"><SearchFilterBar searchValue={urlState.search} onSearchChange={handleSearchChange} searchPlaceholder="Search alerts…"><SelectFilter label="Status" value={urlState.status} options={statusOptions} onChange={handleStatusChange} /><SelectFilter label="Sort" value={urlState.sort} options={sortOptions} onChange={handleSortChange} /></SearchFilterBar></div>
        <ViewSwitcher view={view} onChange={setView} />
      </div>

      {view === "grid" ? (
        filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <Icon name="notifications" size={48} className="text-on-surface-variant/40 mb-4" />
            <h3 className="text-lg font-medium text-on-surface mb-2">No alerts found</h3>
            <p className="text-sm text-on-surface-variant max-w-md">
              {urlState.search || urlState.status
                ? "No alerts match your current filters. Try adjusting your search or filter criteria."
                : "No alerts have been triggered yet."}
            </p>
          </div>
        ) : (
          <><div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5 4xl:grid-cols-6 gap-8 mb-6">
            {paginated.map((a) => (<AlertCard key={a.id} alert={a} onOpen={() => {}} onDelete={() => removeAlert(a.id)} />))}
          </div><Pagination page={urlState.page} pageSize={urlState.pageSize} totalCount={filtered.length} onPageChange={handlePageChange} onPageSizeChange={handlePageSizeChange} /></>
        )
      ) : (
        <DataTable<Alert> columns={tableColumns} data={paginated} totalCount={filtered.length} page={urlState.page} pageSize={urlState.pageSize} onPageChange={handlePageChange} onPageSizeChange={handlePageSizeChange} emptyMessage="No alerts" emptyIcon="notifications" renderRowActions={(row) => (<button type="button" onClick={(e) => { e.stopPropagation(); removeAlert(row.id); }} className="p-1.5 text-on-surface-variant hover:text-error hover:bg-error/10 transition-colors" aria-label="Delete"><Icon name="delete" size={16} /></button>)} />
      )}
    </div>
  );
}
