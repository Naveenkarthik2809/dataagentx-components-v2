"use client";

import { useCallback, useMemo } from "react";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { useUrlState } from "@/hooks/use-url-state";
import { contracts } from "@/lib/mock/generators";

const statusMap: Record<string, StatusType> = {
  compliant: "healthy",
  warning: "pending",
  violated: "failed",
};

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(20),
});

export default function ContractsPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);

  const paginatedData = useMemo(() => {
    const start = (urlState.page - 1) * urlState.pageSize;
    return contracts.slice(start, start + urlState.pageSize);
  }, [urlState.page, urlState.pageSize]);

  const columns: ColumnDef<(typeof contracts)[number], unknown>[] = useMemo(
    () => [
      { accessorKey: "name", header: "Contract" },
      { accessorKey: "dataObject", header: "Data Object" },
      { accessorKey: "owner", header: "Owner" },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ getValue }) => {
          const s = getValue() as string;
          return <StatusBadge status={statusMap[s] ?? "pending"} label={s} />;
        },
      },
      {
        accessorKey: "slaTarget",
        header: "SLA Target",
        cell: ({ getValue }) => `${getValue()}%`,
      },
      {
        accessorKey: "slaActual",
        header: "SLA Actual",
        cell: ({ row }) => {
          const actual = row.original.slaActual;
          const target = row.original.slaTarget;
          return (
            <span className={actual >= target ? "text-tertiary" : "text-error"}>
              {actual}%
            </span>
          );
        },
      },
      { accessorKey: "validationRules", header: "Rules" },
      {
        accessorKey: "lastValidatedAt",
        header: "Last Validated",
        cell: ({ getValue }) => new Date(getValue() as string).toLocaleDateString(),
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
        Data Contracts
      </h1>
      <DataTable
        title="Contracts"
        columns={columns}
        data={paginatedData}
        totalCount={contracts.length}
        page={urlState.page}
        pageSize={urlState.pageSize}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
        emptyMessage="No contracts found"
        emptyIcon="handshake"
      />
    </div>
  );
}
