"use client";

import { useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { type ColumnDef } from "@tanstack/react-table";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { DataTable } from "@/components/ui/data-table";
import { Icon } from "@/components/ui/icon";
import { PromptsSearchFilterBar } from "@/components/agents/prompts-search-filter-bar";
import { usePromptsStore } from "@/stores/prompts-store";
import type { Prompt } from "@/lib/mock/generators";

export default function PromptsPage() {
  const router = useRouter();
  const data = usePromptsStore((s) => s.data);
  const searchQuery = usePromptsStore((s) => s.searchQuery);
  const filters = usePromptsStore((s) => s.filters);
  const sortBy = usePromptsStore((s) => s.sortBy);
  const page = usePromptsStore((s) => s.page);
  const pageSize = usePromptsStore((s) => s.pageSize);
  const setPage = usePromptsStore((s) => s.setPage);
  const setPageSize = usePromptsStore((s) => s.setPageSize);

  // Client-side filtering, sorting
  const filteredSorted = useMemo(() => {
    let result = [...data];

    // 1. Search filter (name, case-insensitive)
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter((p) => p.name.toLowerCase().includes(q));
    }

    // 2. Categorical filters
    if (filters.version && filters.version !== "all") {
      result = result.filter((p) => p.version === filters.version);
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

  const columns: ColumnDef<Prompt, unknown>[] = useMemo(
    () => [
      { accessorKey: "name", header: "Prompt Name" },
      { accessorKey: "version", header: "Version" },
      {
        accessorKey: "variables",
        header: "Variables",
        cell: ({ getValue }) => {
          const vars = getValue() as string[];
          return (
            <div className="flex flex-wrap gap-1">
              {vars.map((v) => (
                <span key={v} className="px-1.5 py-0.5 bg-surface-container-high font-mono text-[length:var(--text-label-sm)] text-on-surface-variant">
                  {`{{${v}}}`}
                </span>
              ))}
            </div>
          );
        },
      },
      {
        accessorKey: "template",
        header: "Template",
        cell: ({ getValue }) => (
          <span className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant truncate block max-w-[300px]">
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
          Prompt Library
        </h1>
        <button
          type="button"
          onClick={() => router.push("/agents/prompt-designer")}
          className="flex items-center gap-2 bg-primary text-on-primary px-4 py-2.5 font-headline text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
        >
          <Icon name="add" size={20} />
          New Prompt
        </button>
      </div>

      <PromptsSearchFilterBar />

      {filteredSorted.length === 0 ? (
        <div className="text-center py-12 text-on-surface-variant font-body text-[length:var(--text-body-md)]">
          No prompts match the current criteria.
        </div>
      ) : (
        <DataTable<Prompt>
          title="Prompts"
          columns={columns}
          data={paginatedData}
          totalCount={filteredSorted.length}
          page={page}
          pageSize={pageSize}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
          emptyMessage="No prompts found"
          emptyIcon="description"
        />
      )}
    </div>
  );
}
