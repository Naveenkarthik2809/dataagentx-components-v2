"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { BillingCard } from "@/components/admin/billing-card";
import { ViewSwitcher, type ViewMode } from "@/components/pipelines/view-switcher";
import { MetricCard } from "@/components/ui/metric-card";
import { Pagination } from "@/components/ui/pagination";
import { SearchFilterBar, SelectFilter } from "@/components/ui/search-filter";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { Icon } from "@/components/ui/icon";
import { useUrlState } from "@/hooks/use-url-state";
import { useBillingStore } from "@/stores/billing-store";
import type { BillingRecord } from "@/lib/mock/generators";

const statusMap: Record<string, StatusType> = { paid: "healthy", pending: "pending", overdue: "failed" };

const urlSchema = z.object({ page: z.coerce.number().int().positive().default(1), pageSize: z.coerce.number().int().positive().default(12), search: z.string().default(""), status: z.string().default(""), sort: z.string().default("newest") });
const statusOptions = [{ label: "Paid", value: "paid" }, { label: "Pending", value: "pending" }, { label: "Overdue", value: "overdue" }];
const sortOptions = [{ label: "Newest", value: "newest" }, { label: "Amount", value: "amount" }, { label: "Period", value: "period" }];

export default function BillingPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);
  const [view, setView] = useState<ViewMode>("grid");
  const data = useBillingStore((s) => s.data);
  const fetchBilling = useBillingStore((s) => s.fetch);
  const removeBillingRecord = useBillingStore((s) => s.remove);

  useEffect(() => {
    fetchBilling();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const totalSpend = data.reduce((s, b) => s + b.amount, 0);

  const filtered = useMemo(() => {
    let r = [...data];
    if (urlState.search) { const q = urlState.search.toLowerCase(); r = r.filter((b) => b.period.includes(q)); }
    if (urlState.status) r = r.filter((b) => b.status === urlState.status);
    r.sort((a, b) => { switch (urlState.sort) { case "amount": return b.amount - a.amount; case "period": return a.period.localeCompare(b.period); default: return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(); } });
    return r;
  }, [data, urlState.search, urlState.status, urlState.sort]);

  const paginated = useMemo(() => { const s = (urlState.page - 1) * urlState.pageSize; return filtered.slice(s, s + urlState.pageSize); }, [filtered, urlState.page, urlState.pageSize]);

  const handleSearchChange = useCallback((search: string) => setUrlState({ search, page: 1 }), [setUrlState]);
  const handleStatusChange = useCallback((status: string) => setUrlState({ status, page: 1 }), [setUrlState]);
  const handleSortChange = useCallback((sort: string) => setUrlState({ sort, page: 1 }), [setUrlState]);
  const handlePageChange = useCallback((page: number) => setUrlState({ page }), [setUrlState]);
  const handlePageSizeChange = useCallback((pageSize: number) => setUrlState({ pageSize, page: 1 }), [setUrlState]);

  const tableColumns: ColumnDef<BillingRecord, unknown>[] = useMemo(() => [
    { accessorKey: "period", header: "Period" },
    { accessorKey: "amount", header: "Amount", cell: ({ getValue, row }) => `${row.original.currency} ${(getValue() as number).toLocaleString()}` },
    { accessorKey: "status", header: "Status", cell: ({ getValue }) => { const s = getValue() as string; return <StatusBadge status={statusMap[s] ?? "pending"} label={s} />; } },
    { accessorKey: "invoiceUrl", header: "Invoice", cell: ({ getValue }) => <a href={getValue() as string} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-label text-[length:var(--text-label-sm)] uppercase tracking-widest">View</a> },
  ], []);

  return (
    <div className="p-[var(--content-padding)]">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <MetricCard label="Current Plan" value="Pro" />
        <MetricCard label="Total Spend (YTD)" value={`$${totalSpend.toLocaleString()}`} trend="up" trendValue="+18%" />
        <MetricCard label="Invoices" value={data.length} trend="neutral" />
        <MetricCard label="Overdue" value={data.filter((b) => b.status === "overdue").length} trend="down" trendValue="-1" />
      </div>

      <div className="flex items-end gap-4 mb-8 flex-wrap">
        <div className="flex-1 min-w-0"><SearchFilterBar searchValue={urlState.search} onSearchChange={handleSearchChange} searchPlaceholder="Search invoices…"><SelectFilter label="Status" value={urlState.status} options={statusOptions} onChange={handleStatusChange} /><SelectFilter label="Sort" value={urlState.sort} options={sortOptions} onChange={handleSortChange} /></SearchFilterBar></div>
        <ViewSwitcher view={view} onChange={setView} />
      </div>

      {view === "grid" ? (
        filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <Icon name="receipt" size={48} className="text-on-surface-variant/40 mb-4" />
            <h3 className="text-lg font-medium text-on-surface mb-2">No invoices found</h3>
            <p className="text-sm text-on-surface-variant max-w-md">
              {urlState.search || urlState.status
                ? "No invoices match your current filters. Try adjusting your search or filter criteria."
                : "No billing records available yet."}
            </p>
          </div>
        ) : (
          <><div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5 4xl:grid-cols-6 gap-8 mb-6">
            {paginated.map((b) => (<BillingCard key={b.id} record={b} onOpen={() => {}} onDelete={() => removeBillingRecord(b.id)} />))}
          </div><Pagination page={urlState.page} pageSize={urlState.pageSize} totalCount={filtered.length} onPageChange={handlePageChange} onPageSizeChange={handlePageSizeChange} /></>
        )
      ) : (
        <DataTable<BillingRecord> columns={tableColumns} data={paginated} totalCount={filtered.length} page={urlState.page} pageSize={urlState.pageSize} onPageChange={handlePageChange} onPageSizeChange={handlePageSizeChange} emptyMessage="No invoices" emptyIcon="receipt" renderRowActions={(row) => (<button type="button" onClick={(e) => { e.stopPropagation(); removeBillingRecord(row.id); }} className="p-1.5 text-on-surface-variant hover:text-error hover:bg-error/10 transition-colors" aria-label="Delete"><Icon name="delete" size={16} /></button>)} />
      )}
    </div>
  );
}
