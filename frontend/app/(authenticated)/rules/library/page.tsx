"use client";

import { useCallback, useMemo } from "react";
import { type ColumnDef } from "@tanstack/react-table";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { RulesSearchFilterBar } from "@/components/rules/search-filter-bar";
import { useRulesStore } from "@/stores/rules-store";
import type { Rule } from "@/lib/mock/generators";

const statusMap: Record<string, StatusType> = {
  active: "healthy",
  inactive: "stopped",
  draft: "pending",
};

export default function RuleLibraryPage() {
  const data = useRulesStore((s) => s.data);
  const searchQuery = useRulesStore((s) => s.searchQuery);
  const filters = useRulesStore((s) => s.filters);
  const sortBy = useRulesStore((s) => s.sortBy);
  const page = useRulesStore((s) => s.page);
  const pageSize = useRulesStore((s) => s.pageSize);
  const setPage = useRulesStore((s) => s.setPage);
  const setPageSize = useRulesStore((s) => s.setPageSize);

  // Client-side filtering, sorting
  const filteredSorted = useMemo(() => {
    let result = [...data];

    // 1. Search filter
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (r) => r.name.toLowerCase().includes(q)
      );
    }

    // 2. Categorical filters
    if (filters.status && filters.status !== "all") {
      result = result.filter((r) => r.status === filters.status);
    }
    if (filters.type && filters.type !== "all") {
      result = result.filter((r) => r.type === filters.type);
    }
    if (filters.owner && filters.owner !== "all") {
      result = result.filter((r) => r.owner === filters.owner);
    }

    // 3. Sort
    result.sort((a, b) => {
      switch (sortBy) {
        case "nameAsc":
          return a.name.localeCompare(b.name);
        case "nameDesc":
          return b.name.localeCompare(a.name);
        case "priorityHigh":
          return b.priority - a.priority;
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

  const columns: ColumnDef<Rule, unknown>[] = useMemo(
    () => [
      { accessorKey: "name", header: "Rule Name" },
      {
        accessorKey: "type",
        header: "Type",
        cell: ({ getValue }) => (
          <span className="px-2 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
            {getValue() as string}
          </span>
        ),
      },
      { accessorKey: "priority", header: "Priority" },
      { accessorKey: "conditionCount", header: "Conditions" },
      { accessorKey: "actionCount", header: "Actions" },
      { accessorKey: "owner", header: "Owner", cell: ({ getValue }) => (getValue() as string).split("@")[0] },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ getValue }) => {
          const s = getValue() as string;
          return <StatusBadge status={statusMap[s] ?? "pending"} label={s} />;
        },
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
        Rule Library
      </h1>

      <RulesSearchFilterBar />

      {filteredSorted.length === 0 ? (
        <div className="text-center py-12 text-on-surface-variant font-body text-[length:var(--text-body-md)]">
          No rules match the current criteria.
        </div>
      ) : (
        <DataTable<Rule>
          title="Rules"
          columns={columns}
          data={paginatedData}
          totalCount={filteredSorted.length}
          page={page}
          pageSize={pageSize}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
          emptyMessage="No rules defined"
          emptyIcon="rule"
        />
      )}
    </div>
  );
}
