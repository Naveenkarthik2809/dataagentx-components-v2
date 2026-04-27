"use client";

import { useCallback, useMemo } from "react";
import { type ColumnDef } from "@tanstack/react-table";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { AiModelsSearchFilterBar } from "@/components/ai-models/search-filter-bar";
import { useAiModelsStore } from "@/stores/ai-models-store";
import type { AiModel } from "@/lib/mock/generators";

const statusMap: Record<string, StatusType> = {
  available: "pending",
  deployed: "healthy",
  deprecated: "stopped",
};

export default function ModelRegistryPage() {
  const data = useAiModelsStore((s) => s.data);
  const searchQuery = useAiModelsStore((s) => s.searchQuery);
  const filters = useAiModelsStore((s) => s.filters);
  const sortBy = useAiModelsStore((s) => s.sortBy);
  const page = useAiModelsStore((s) => s.page);
  const pageSize = useAiModelsStore((s) => s.pageSize);
  const setPage = useAiModelsStore((s) => s.setPage);
  const setPageSize = useAiModelsStore((s) => s.setPageSize);

  // Client-side filtering, sorting
  const filteredSorted = useMemo(() => {
    let result = [...data];

    // 1. Search filter (name and description if exists — AiModel has no description)
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (m) => m.name.toLowerCase().includes(q)
      );
    }

    // 2. Categorical filters
    if (filters.status && filters.status !== "all") {
      result = result.filter((m) => m.status === filters.status);
    }
    if (filters.type && filters.type !== "all") {
      result = result.filter((m) => m.type === filters.type);
    }
    if (filters.provider && filters.provider !== "all") {
      result = result.filter((m) => m.provider === filters.provider);
    }

    // 3. Sort
    result.sort((a, b) => {
      switch (sortBy) {
        case "nameAsc":
          return a.name.localeCompare(b.name);
        case "nameDesc":
          return b.name.localeCompare(a.name);
        case "lowestCost":
          return a.costPer1kTokens - b.costPer1kTokens;
        case "lowestLatency":
          return a.latencyMs - b.latencyMs;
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

  const columns: ColumnDef<AiModel, unknown>[] = useMemo(
    () => [
      { accessorKey: "name", header: "Model" },
      { accessorKey: "provider", header: "Provider" },
      {
        accessorKey: "type",
        header: "Type",
        cell: ({ getValue }) => (
          <span className="px-2 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
            {getValue() as string}
          </span>
        ),
      },
      { accessorKey: "version", header: "Version" },
      {
        accessorKey: "contextWindow",
        header: "Context",
        cell: ({ getValue }) => (getValue() as number).toLocaleString(),
      },
      {
        accessorKey: "costPer1kTokens",
        header: "Cost/1k",
        cell: ({ getValue }) => `${getValue()}`,
      },
      {
        accessorKey: "latencyMs",
        header: "Latency",
        cell: ({ getValue }) => `${getValue()}ms`,
      },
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
        Model Registry
      </h1>

      <AiModelsSearchFilterBar />

      {filteredSorted.length === 0 ? (
        <div className="text-center py-12 text-on-surface-variant font-body text-[length:var(--text-body-md)]">
          No models match the current criteria.
        </div>
      ) : (
        <DataTable<AiModel>
          title="AI Models"
          columns={columns}
          data={paginatedData}
          totalCount={filteredSorted.length}
          page={page}
          pageSize={pageSize}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
          emptyMessage="No models registered"
          emptyIcon="model_training"
        />
      )}
    </div>
  );
}
