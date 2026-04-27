"use client";

import { useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { Pagination } from "@/components/ui/pagination";
import { Icon } from "@/components/ui/icon";
import { AgentsSearchFilterBar } from "@/components/agents/search-filter-bar";
import { useAgentsStore } from "@/stores/agents-store";

const statusMap: Record<string, StatusType> = {
  active: "healthy",
  inactive: "stopped",
  error: "failed",
};

export default function AgentLibraryPage() {
  const router = useRouter();
  const data = useAgentsStore((s) => s.data);
  const searchQuery = useAgentsStore((s) => s.searchQuery);
  const filters = useAgentsStore((s) => s.filters);
  const sortBy = useAgentsStore((s) => s.sortBy);
  const page = useAgentsStore((s) => s.page);
  const pageSize = useAgentsStore((s) => s.pageSize);
  const setPage = useAgentsStore((s) => s.setPage);
  const setPageSize = useAgentsStore((s) => s.setPageSize);

  // Client-side filtering, sorting
  const filteredSorted = useMemo(() => {
    let result = [...data];

    // 1. Search filter (name + description)
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          (a.description?.toLowerCase().includes(q) ?? false)
      );
    }

    // 2. Categorical filters
    if (filters.status && filters.status !== "all") {
      result = result.filter((a) => a.status === filters.status);
    }
    if (filters.modelName && filters.modelName !== "all") {
      result = result.filter((a) => a.modelName === filters.modelName);
    }

    // 3. Sort
    result.sort((a, b) => {
      switch (sortBy) {
        case "nameAsc":
          return a.name.localeCompare(b.name);
        case "nameDesc":
          return b.name.localeCompare(a.name);
        case "mostRuns":
          return b.totalRuns - a.totalRuns;
        case "highestSuccessRate":
          return b.successRate - a.successRate;
        default:
          return a.name.localeCompare(b.name);
      }
    });

    return result;
  }, [data, searchQuery, filters, sortBy]);

  // 4. Pagination slice
  const paginatedData = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredSorted.slice(start, start + pageSize);
  }, [filteredSorted, page, pageSize]);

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
          Agent Library
        </h1>
        <button
          type="button"
          onClick={() => router.push("/agents/builder")}
          className="flex items-center gap-2 bg-primary text-on-primary px-4 py-2.5 font-headline text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
        >
          <Icon name="add" size={20} />
          New Agent
        </button>
      </div>

      <AgentsSearchFilterBar />

      {filteredSorted.length === 0 ? (
        <div className="text-center py-12 text-on-surface-variant font-body text-[length:var(--text-body-md)]">
          No agents match the current criteria.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-4">
            {paginatedData.map((agent) => (
              <div key={agent.id} className="bg-surface-container-lowest shadow-brutalist p-5 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <StatusBadge status={statusMap[agent.status] ?? "pending"} label={agent.status} />
                  <span className="px-2 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                    {agent.modelName}
                  </span>
                </div>
                <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">
                  {agent.name}
                </span>
                <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
                  {agent.description}
                </p>
                <div className="flex items-center justify-between mt-auto pt-2 border-t border-outline-variant/50">
                  <div className="flex items-center gap-1 text-on-surface-variant">
                    <Icon name="play_circle" size={14} />
                    <span className="font-label text-[length:var(--text-label-sm)]">{agent.totalRuns} runs</span>
                  </div>
                  <span className="font-label text-[length:var(--text-label-sm)] text-tertiary">{agent.successRate}%</span>
                </div>
              </div>
            ))}
          </div>

          <Pagination
            page={page}
            pageSize={pageSize}
            totalCount={filteredSorted.length}
            onPageChange={handlePageChange}
            onPageSizeChange={handlePageSizeChange}
          />
        </>
      )}
    </div>
  );
}
