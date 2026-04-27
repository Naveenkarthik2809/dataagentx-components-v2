"use client";

import { useCallback, useMemo } from "react";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { Icon } from "@/components/ui/icon";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { Pagination } from "@/components/ui/pagination";
import { Fab } from "@/components/ui/fab";
import { PermissionGate } from "@/components/ui/permission-gate";
import { SourcesSearchFilterBar } from "@/components/data/sources-search-filter-bar";
import { useDataSourcesStore } from "@/stores/data-sources-store";
import { useRouter } from "next/navigation";

export default function SourcesPage() {
  const router = useRouter();

  const data = useDataSourcesStore((s) => s.data);
  const searchQuery = useDataSourcesStore((s) => s.searchQuery);
  const filters = useDataSourcesStore((s) => s.filters);
  const sortBy = useDataSourcesStore((s) => s.sortBy);
  const page = useDataSourcesStore((s) => s.page);
  const pageSize = useDataSourcesStore((s) => s.pageSize);
  const setPage = useDataSourcesStore((s) => s.setPage);
  const setPageSize = useDataSourcesStore((s) => s.setPageSize);
  const remove = useDataSourcesStore((s) => s.remove);

  // Client-side filter pipeline: search → categorical filters → sort
  const filteredSorted = useMemo(() => {
    let result = [...data];

    // 1. Search filter (name, case-insensitive)
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter((s) => s.name.toLowerCase().includes(q));
    }

    // 2. Categorical filters
    if (filters.status && filters.status !== "all") {
      result = result.filter((s) => s.status === filters.status);
    }
    if (filters.connectorType && filters.connectorType !== "all") {
      result = result.filter((s) => s.connectorType === filters.connectorType);
    }
    if (filters.owner && filters.owner !== "all") {
      result = result.filter((s) => s.owner === filters.owner);
    }

    // 3. Sort
    result.sort((a, b) => {
      switch (sortBy) {
        case "nameAsc":
          return a.name.localeCompare(b.name);
        case "nameDesc":
          return b.name.localeCompare(a.name);
        case "mostRecords":
          return b.recordCount - a.recordCount;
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

      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">
        Sources
      </h1>

      {/* AI Insight Banner */}
      <div className="bg-primary text-on-primary p-5 shadow-brutalist mb-6">
        <div className="flex items-start gap-3">
          <Icon name="auto_awesome" size={20} />
          <p className="font-body text-[length:var(--text-body-md)] opacity-90">
            3 sources synced successfully in the last hour. 1 source requires attention due to schema drift.
          </p>
        </div>
      </div>

      <SourcesSearchFilterBar />

      {/* Section header */}
      <h2 className="border-l-4 border-primary pl-3 py-2 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
        Active Sources
      </h2>

      {filteredSorted.length === 0 ? (
        <div className="text-center py-12 text-on-surface-variant font-body text-[length:var(--text-body-md)]">
          No sources match the current criteria.
        </div>
      ) : (
        <>
          {/* Card grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-4">
            {paginatedData.map((source) => (
              <div
                key={source.id}
                className={`bg-surface-container-lowest p-5 flex flex-col gap-3 hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform cursor-pointer ${
                  source.status === "failed"
                    ? "border border-error-container hover:border-error shadow-[var(--shadow-error)]"
                    : "shadow-brutalist"
                }`}
                onClick={() => router.push(`/data/sources/${source.id}`)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === "Enter") router.push(`/data/sources/${source.id}`); }}
              >
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                    {source.connectorType}
                  </span>
                  <StatusBadge status={source.status === "paused" ? "stopped" : source.status as StatusType} />
                </div>

                <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">
                  {source.name}
                </span>

                <div className="flex items-center justify-between text-on-surface-variant">
                  <span className="font-label text-[length:var(--text-label-sm)]">
                    {source.transferRate}
                  </span>
                  <span className="font-label text-[length:var(--text-label-sm)]">
                    {source.recordCount.toLocaleString()} records
                  </span>
                </div>

                {/* Action buttons */}
                <div className="flex gap-2 mt-auto pt-2 border-t border-outline-variant/50">
                  <PermissionGate resource="data.sources" action="edit">
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); }}
                      className="p-1.5 text-on-surface-variant hover:text-primary transition-colors"
                      aria-label="Edit source"
                    >
                      <Icon name="edit" size={16} />
                    </button>
                  </PermissionGate>
                  <PermissionGate resource="data.sources" action="delete">
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); remove(source.id); }}
                      className="p-1.5 text-on-surface-variant hover:text-error transition-colors"
                      aria-label="Delete source"
                    >
                      <Icon name="delete" size={16} />
                    </button>
                  </PermissionGate>
                  <PermissionGate resource="data.sources" action="execute">
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); }}
                      className="p-1.5 text-on-surface-variant hover:text-primary transition-colors"
                      aria-label="Sync source"
                    >
                      <Icon name="sync" size={16} />
                    </button>
                  </PermissionGate>
                </div>
              </div>
            ))}

            {/* Deploy New Source placeholder */}
            <button
              type="button"
              onClick={() => router.push("/data/sources")}
              className="flex flex-col items-center justify-center gap-3 p-5 border-2 border-dashed border-outline-variant min-h-[180px] hover:border-primary hover:text-primary transition-colors text-on-surface-variant"
            >
              <Icon name="add_circle" size={32} />
              <span className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest">
                Deploy New Source
              </span>
            </button>
          </div>

          {/* Pagination */}
          <Pagination
            page={page}
            pageSize={pageSize}
            totalCount={filteredSorted.length}
            onPageChange={handlePageChange}
            onPageSizeChange={handlePageSizeChange}
          />
        </>
      )}

      <Fab label="New Source" onClick={() => router.push("/data/sources")} />
    </div>
  );
}
