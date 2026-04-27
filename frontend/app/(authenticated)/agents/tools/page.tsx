"use client";

import { useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { type ColumnDef } from "@tanstack/react-table";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { DataTable } from "@/components/ui/data-table";
import { Icon } from "@/components/ui/icon";
import { ToolsSearchFilterBar } from "@/components/agents/tools-search-filter-bar";
import { useToolsStore } from "@/stores/tools-store";
import type { AgentTool } from "@/lib/mock/generators";

const typeColors: Record<string, string> = {
  mcp: "bg-primary text-on-primary",
  function: "bg-tertiary text-on-primary",
  api: "bg-secondary text-on-primary",
  webhook: "bg-surface-container-high text-on-surface-variant",
};

export default function ToolsPage() {
  const router = useRouter();
  const data = useToolsStore((s) => s.data);
  const searchQuery = useToolsStore((s) => s.searchQuery);
  const filters = useToolsStore((s) => s.filters);
  const sortBy = useToolsStore((s) => s.sortBy);
  const page = useToolsStore((s) => s.page);
  const pageSize = useToolsStore((s) => s.pageSize);
  const setPage = useToolsStore((s) => s.setPage);
  const setPageSize = useToolsStore((s) => s.setPageSize);

  // Client-side filtering, sorting
  const filteredSorted = useMemo(() => {
    let result = [...data];

    // 1. Search filter (name + description, case-insensitive)
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          (t.description?.toLowerCase().includes(q) ?? false),
      );
    }

    // 2. Categorical filters
    if (filters.type && filters.type !== "all") {
      result = result.filter((t) => t.type === filters.type);
    }

    // 3. Sort
    result.sort((a, b) => {
      switch (sortBy) {
        case "nameAsc":
          return a.name.localeCompare(b.name);
        case "nameDesc":
          return b.name.localeCompare(a.name);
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

  const columns: ColumnDef<AgentTool, unknown>[] = useMemo(
    () => [
      {
        accessorKey: "name",
        header: "Tool Name",
        cell: ({ getValue }) => (
          <code className="font-mono text-[length:var(--text-body-md)] text-on-surface">{getValue() as string}</code>
        ),
      },
      {
        accessorKey: "type",
        header: "Type",
        cell: ({ getValue }) => {
          const t = getValue() as string;
          return (
            <span className={`px-2 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest ${typeColors[t] ?? "bg-surface-container-high text-on-surface-variant"}`}>
              {t}
            </span>
          );
        },
      },
      { accessorKey: "description", header: "Description" },
      {
        accessorKey: "endpoint",
        header: "Endpoint",
        cell: ({ getValue }) => (
          <span className="font-mono text-[length:var(--text-body-sm)] text-on-surface-variant truncate block max-w-[250px]">
            {getValue() as string}
          </span>
        ),
      },
      {
        accessorKey: "createdAt",
        header: "Created",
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
      <div className="flex items-center justify-between mb-6">
        <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface">
          Tool &amp; MCP Bindings
        </h1>
        <button
          type="button"
          onClick={() => router.push("/agents/tools/new")}
          className="flex items-center gap-2 bg-primary text-on-primary px-4 py-2.5 font-headline text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
        >
          <Icon name="add" size={20} />
          New Tool
        </button>
      </div>

      <ToolsSearchFilterBar />

      {filteredSorted.length === 0 ? (
        <div className="text-center py-12 text-on-surface-variant font-body text-[length:var(--text-body-md)]">
          No tools match the current criteria.
        </div>
      ) : (
        <DataTable<AgentTool>
          title="Tools"
          columns={columns}
          data={paginatedData}
          totalCount={filteredSorted.length}
          page={page}
          pageSize={pageSize}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
          emptyMessage="No tools configured"
          emptyIcon="build"
        />
      )}
    </div>
  );
}
