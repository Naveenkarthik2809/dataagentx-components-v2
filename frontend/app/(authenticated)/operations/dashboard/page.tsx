"use client";

import { useCallback, useMemo, useState } from "react";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { HealthCard } from "@/components/operations/health-card";
import { ViewSwitcher, type ViewMode } from "@/components/pipelines/view-switcher";
import { MetricCard } from "@/components/ui/metric-card";
import { Pagination } from "@/components/ui/pagination";
import { SearchFilterBar, SelectFilter } from "@/components/ui/search-filter";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { Icon } from "@/components/ui/icon";
import { useUrlState } from "@/hooks/use-url-state";
import { healthStatuses, alerts, type HealthStatus } from "@/lib/mock/generators";

const healthMap: Record<string, StatusType> = { healthy: "healthy", degraded: "syncing", down: "failed" };
const uptime = 99.94;
const errorRate = 0.12;
const throughput = 12_450;

const urlSchema = z.object({ page: z.coerce.number().int().positive().default(1), pageSize: z.coerce.number().int().positive().default(12), search: z.string().default(""), status: z.string().default(""), sort: z.string().default("service") });
const statusOptions = [{ label: "Healthy", value: "healthy" }, { label: "Degraded", value: "degraded" }, { label: "Down", value: "down" }];
const sortOptions = [{ label: "Service", value: "service" }, { label: "Uptime", value: "uptime" }, { label: "Response Time", value: "response" }];

export default function OperationsDashboardPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);
  const [view, setView] = useState<ViewMode>("grid");
  const [services, setServices] = useState([...healthStatuses]);

  const filtered = useMemo(() => {
    let r = [...services];
    if (urlState.search) { const q = urlState.search.toLowerCase(); r = r.filter((s) => s.service.toLowerCase().includes(q)); }
    if (urlState.status) r = r.filter((s) => s.status === urlState.status);
    r.sort((a, b) => { switch (urlState.sort) { case "uptime": return b.uptime - a.uptime; case "response": return a.responseTimeMs - b.responseTimeMs; default: return a.service.localeCompare(b.service); } });
    return r;
  }, [services, urlState.search, urlState.status, urlState.sort]);

  const paginated = useMemo(() => { const s = (urlState.page - 1) * urlState.pageSize; return filtered.slice(s, s + urlState.pageSize); }, [filtered, urlState.page, urlState.pageSize]);

  const handleSearchChange = useCallback((search: string) => setUrlState({ search, page: 1 }), [setUrlState]);
  const handleStatusChange = useCallback((status: string) => setUrlState({ status, page: 1 }), [setUrlState]);
  const handleSortChange = useCallback((sort: string) => setUrlState({ sort, page: 1 }), [setUrlState]);
  const handlePageChange = useCallback((page: number) => setUrlState({ page }), [setUrlState]);
  const handlePageSizeChange = useCallback((pageSize: number) => setUrlState({ pageSize, page: 1 }), [setUrlState]);

  const tableColumns: ColumnDef<HealthStatus, unknown>[] = useMemo(() => [
    { accessorKey: "service", header: "Service" },
    { accessorKey: "status", header: "Status", cell: ({ getValue }) => { const s = getValue() as string; return <StatusBadge status={healthMap[s] ?? "pending"} label={s} />; } },
    { accessorKey: "uptime", header: "Uptime", cell: ({ getValue }) => `${getValue()}%` },
    { accessorKey: "responseTimeMs", header: "Response", cell: ({ getValue }) => `${getValue()}ms` },
  ], []);

  return (
    <div className="p-[var(--content-padding)]">
      <header className="mb-8 max-w-5xl">
        <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface tracking-tight leading-none mb-4">Operations Dashboard</h1>
        <p className="text-lg text-on-surface-variant font-body max-w-2xl border-l-4 border-primary pl-4">Monitor system health, uptime, and service performance.</p>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <MetricCard label="Uptime" value={`${uptime}%`} trend="up" trendValue="+0.02%" sparklineData={[99.8, 99.85, 99.9, 99.92, uptime]} />
        <MetricCard label="Error Rate" value={`${errorRate}%`} trend="down" trendValue="-0.05%" sparklineData={[0.25, 0.2, 0.18, 0.15, errorRate]} />
        <MetricCard label="Throughput" value={`${throughput.toLocaleString()} req/s`} trend="up" trendValue="+8%" sparklineData={[10000, 11000, 11500, 12000, throughput]} />
        <MetricCard label="Open Alerts" value={alerts.filter((a) => a.status === "open").length} trend="down" trendValue="-3" />
      </div>

      <div className="flex items-end gap-4 mb-8 flex-wrap">
        <div className="flex-1 min-w-0">
          <SearchFilterBar searchValue={urlState.search} onSearchChange={handleSearchChange} searchPlaceholder="Search services…">
            <SelectFilter label="Status" value={urlState.status} options={statusOptions} onChange={handleStatusChange} />
            <SelectFilter label="Sort" value={urlState.sort} options={sortOptions} onChange={handleSortChange} />
          </SearchFilterBar>
        </div>
        <ViewSwitcher view={view} onChange={setView} />
      </div>

      {view === "grid" ? (
        <><div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5 4xl:grid-cols-6 gap-8 mb-6">
          {paginated.map((svc) => (<HealthCard key={svc.id} item={svc} onOpen={() => {}} onDelete={() => setServices((p) => p.filter((s) => s.id !== svc.id))} />))}
        </div><Pagination page={urlState.page} pageSize={urlState.pageSize} totalCount={filtered.length} onPageChange={handlePageChange} onPageSizeChange={handlePageSizeChange} /></>
      ) : (
        <DataTable<HealthStatus> columns={tableColumns} data={paginated} totalCount={filtered.length} page={urlState.page} pageSize={urlState.pageSize} onPageChange={handlePageChange} onPageSizeChange={handlePageSizeChange} emptyMessage="No services" emptyIcon="dns" />
      )}
    </div>
  );
}
