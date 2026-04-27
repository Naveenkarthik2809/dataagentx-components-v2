"use client";

import { useCallback, useMemo } from "react";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { Icon } from "@/components/ui/icon";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { Pagination } from "@/components/ui/pagination";
import { DestinationsSearchFilterBar } from "@/components/data/destinations-search-filter-bar";
import { useDestinationsStore } from "@/stores/destinations-store";

const statusMap: Record<string, StatusType> = {
  active: "healthy",
  inactive: "stopped",
  error: "failed",
};

export default function DestinationsPage() {
  const data = useDestinationsStore((s) => s.data);
  const searchQuery = useDestinationsStore((s) => s.searchQuery);
  const filters = useDestinationsStore((s) => s.filters);
  const sortBy = useDestinationsStore((s) => s.sortBy);
  const page = useDestinationsStore((s) => s.page);
  const pageSize = useDestinationsStore((s) => s.pageSize);
  const setPage = useDestinationsStore((s) => s.setPage);
  const setPageSize = useDestinationsStore((s) => s.setPageSize);

  // Client-side filter pipeline: search → categorical filters → sort
  const filteredSorted = useMemo(() => {
    let result = [...data];

    // 1. Search filter (name, case-insensitive)
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter((d) => d.name.toLowerCase().includes(q));
    }

    // 2. Categorical filters
    if (filters.status && filters.status !== "all") {
      result = result.filter((d) => d.status === filters.status);
    }
    if (filters.type && filters.type !== "all") {
      result = result.filter((d) => d.type === filters.type);
    }
    if (filters.owner && filters.owner !== "all") {
      result = result.filter((d) => d.owner === filters.owner);
    }

    // 3. Sort
    result.sort((a, b) => {
      switch (sortBy) {
        case "nameAsc":
          return a.name.localeCompare(b.name);
        case "nameDesc":
          return b.name.localeCompare(a.name);
        case "mostRecordsWritten":
          return b.recordsWritten - a.recordsWritten;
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
          Destinations
        </h1>
        <button
          type="button"
          onClick={() => {}}
          className="flex items-center gap-2 bg-primary text-on-primary px-4 py-2.5 font-headline text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
        >
          <Icon name="add" size={20} />
          New Destination
        </button>
      </div>

      <DestinationsSearchFilterBar />

      <h2 className="border-l-4 border-primary pl-3 py-2 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
        Active Destinations
      </h2>

      {filteredSorted.length === 0 ? (
        <div className="text-center py-12 text-on-surface-variant font-body text-[length:var(--text-body-md)]">
          No destinations match the current criteria.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-4">
            {paginatedData.map((dest) => (
              <div
                key={dest.id}
                className="bg-surface-container-lowest shadow-brutalist p-5 flex flex-col gap-3 hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
              >
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                    {dest.type}
                  </span>
                  <StatusBadge status={statusMap[dest.status] ?? "pending"} />
                </div>

                <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">
                  {dest.name}
                </span>

                <div className="flex items-center justify-between text-on-surface-variant">
                  <span className="font-label text-[length:var(--text-label-sm)]">
                    {dest.recordsWritten.toLocaleString()} records
                  </span>
                  <span className="font-label text-[length:var(--text-label-sm)]">
                    {new Date(dest.lastWriteAt).toLocaleDateString()}
                  </span>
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
