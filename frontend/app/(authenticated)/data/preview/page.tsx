"use client";

import { useCallback, useMemo } from "react";
import { type ColumnDef } from "@tanstack/react-table";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { DataTable } from "@/components/ui/data-table";
import { PreviewSearchFilterBar } from "@/components/data/preview-search-filter-bar";
import { useDataObjectsStore } from "@/stores/data-objects-store";
import type { DataObject } from "@/lib/mock/generators";

const typeColors: Record<string, string> = {
  table: "text-primary",
  view: "text-tertiary",
  materialized_view: "text-secondary",
  stream: "text-on-surface-variant",
};

export default function PreviewPage() {
  const data = useDataObjectsStore((s) => s.data);
  const searchQuery = useDataObjectsStore((s) => s.searchQuery);
  const filters = useDataObjectsStore((s) => s.filters);
  const sortBy = useDataObjectsStore((s) => s.sortBy);
  const page = useDataObjectsStore((s) => s.page);
  const pageSize = useDataObjectsStore((s) => s.pageSize);
  const setPage = useDataObjectsStore((s) => s.setPage);
  const setPageSize = useDataObjectsStore((s) => s.setPageSize);

  // Client-side filtering, sorting
  const filteredSorted = useMemo(() => {
    let result = [...data];

    // 1. Search filter (name, case-insensitive)
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter((r) => r.name.toLowerCase().includes(q));
    }

    // 2. Categorical filters
    if (filters.type && filters.type !== "all") {
      result = result.filter((r) => r.type === filters.type);
    }
    if (filters.source && filters.source !== "all") {
      result = result.filter((r) => r.source === filters.source);
    }

    // 3. Sort
    result.sort((a, b) => {
      switch (sortBy) {
        case "nameAsc":
          return a.name.localeCompare(b.name);
        case "nameDesc":
          return b.name.localeCompare(a.name);
        case "mostRows":
          return b.rowCount - a.rowCount;
        case "newest":
        default:
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
    });

    return result;
  }, [data, searchQuery, filters, sortBy]);

  // 4. Pagination slice
  const paginatedData = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredSorted.slice(start, start + pageSize);
  }, [filteredSorted, page, pageSize]);

  const columns: ColumnDef<DataObject, unknown>[] = useMemo(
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

  const handlePageChange = useCallback((p: number) => setPage(p), [setPage]);
  const handlePageSizeChange = useCallback(
    (size: number) => setPageSize(size),
    [setPageSize],
  );

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />

      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">
        Data Preview
      </h1>

      <PreviewSearchFilterBar />

      {filteredSorted.length === 0 ? (
        <div className="text-center py-12 text-on-surface-variant font-body text-[length:var(--text-body-md)]">
          No data objects match the current criteria.
        </div>
      ) : (
        <DataTable<DataObject>
          title="Data Objects"
          columns={columns}
          data={paginatedData}
          totalCount={filteredSorted.length}
          page={page}
          pageSize={pageSize}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
          emptyMessage="No data objects found"
          emptyIcon="table_chart"
        />
      )}
    </div>
  );
}
