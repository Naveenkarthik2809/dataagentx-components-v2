"use client";

import { useCallback, useMemo } from "react";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { DataTable } from "@/components/ui/data-table";
import { useUrlState } from "@/hooks/use-url-state";
import { dataObjects } from "@/lib/mock/generators";

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(20),
});

type DataObj = (typeof dataObjects)[number];

const typeColors: Record<string, string> = {
  table: "text-primary",
  view: "text-tertiary",
  materialized_view: "text-secondary",
  stream: "text-on-surface-variant",
};

export default function PreviewPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);

  const paginatedData = useMemo(() => {
    const start = (urlState.page - 1) * urlState.pageSize;
    return dataObjects.slice(start, start + urlState.pageSize);
  }, [urlState.page, urlState.pageSize]);

  const columns: ColumnDef<DataObj, unknown>[] = useMemo(
    () => [
      { accessorKey: "name", header: "Name" },
      {
        accessorKey: "type",
        header: "Type",
        cell: ({ getValue }) => {
          const t = getValue() as string;
          return (
            <span className={`font-label text-[length:var(--text-label-md)] uppercase tracking-widest ${typeColors[t] ?? ""}`}>
              {t.replace(/_/g, " ")}
            </span>
          );
        },
      },
      { accessorKey: "source", header: "Source" },
      { accessorKey: "fieldCount", header: "Fields" },
      {
        accessorKey: "rowCount",
        header: "Rows",
        cell: ({ getValue }) => (getValue() as number).toLocaleString(),
      },
      {
        accessorKey: "lastUpdatedAt",
        header: "Last Updated",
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
        Data Preview
      </h1>

      <DataTable<DataObj>
        title="Data Objects"
        columns={columns}
        data={paginatedData}
        totalCount={dataObjects.length}
        page={urlState.page}
        pageSize={urlState.pageSize}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
        emptyMessage="No data objects found"
        emptyIcon="table_chart"
      />
    </div>
  );
}
