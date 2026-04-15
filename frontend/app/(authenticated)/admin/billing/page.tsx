"use client";

import { useCallback, useMemo } from "react";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { MetricCard } from "@/components/ui/metric-card";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { Icon } from "@/components/ui/icon";
import { useUrlState } from "@/hooks/use-url-state";
import { billingRecords, type BillingRecord } from "@/lib/mock/generators";

const statusMap: Record<string, StatusType> = {
  paid: "healthy",
  pending: "pending",
  overdue: "failed",
};

const totalSpend = billingRecords.reduce((s, b) => s + b.amount, 0);
const currentPlan = "Pro";

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(12),
});

export default function BillingPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);

  const paginatedData = useMemo(() => {
    const start = (urlState.page - 1) * urlState.pageSize;
    return billingRecords.slice(start, start + urlState.pageSize);
  }, [urlState.page, urlState.pageSize]);

  const columns: ColumnDef<BillingRecord, unknown>[] = useMemo(
    () => [
      { accessorKey: "period", header: "Period" },
      {
        accessorKey: "amount",
        header: "Amount",
        cell: ({ getValue, row }) => `${row.original.currency} $${(getValue() as number).toLocaleString()}`,
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ getValue }) => {
          const s = getValue() as string;
          return <StatusBadge status={statusMap[s] ?? "pending"} label={s} />;
        },
      },
      {
        accessorKey: "invoiceUrl",
        header: "Invoice",
        cell: ({ getValue }) => (
          <a href={getValue() as string} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-label text-[length:var(--text-label-sm)] uppercase tracking-widest">
            View
          </a>
        ),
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
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-8">
        Billing &amp; Usage
      </h1>

      {/* Plan & summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <MetricCard label="Current Plan" value={currentPlan} />
        <MetricCard label="Total Spend (YTD)" value={`$${totalSpend.toLocaleString()}`} trend="up" trendValue="+18%" />
        <MetricCard label="Invoices" value={billingRecords.length} trend="neutral" />
        <MetricCard label="Overdue" value={billingRecords.filter((b) => b.status === "overdue").length} trend="down" trendValue="-1" />
      </div>

      {/* Payment method */}
      <div className="bg-surface-container-lowest shadow-brutalist p-5 mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Icon name="credit_card" size={24} className="text-primary" />
          <div>
            <span className="font-headline text-[length:var(--text-title-sm)] text-on-surface">Visa ending in 4242</span>
            <span className="block font-label text-[length:var(--text-label-sm)] text-on-surface-variant">Expires 12/2026</span>
          </div>
        </div>
        <button type="button" className="text-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest hover:underline">
          Update
        </button>
      </div>

      {/* Invoice history */}
      <DataTable<BillingRecord>
        title="Invoice History"
        columns={columns}
        data={paginatedData}
        totalCount={billingRecords.length}
        page={urlState.page}
        pageSize={urlState.pageSize}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
        emptyMessage="No invoices"
        emptyIcon="receipt"
      />
    </div>
  );
}
