"use client";

import { useCallback, useMemo, useState } from "react";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { Icon } from "@/components/ui/icon";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { Pagination } from "@/components/ui/pagination";
import { PermissionGate } from "@/components/ui/permission-gate";
import { SourcesSearchFilterBar } from "@/components/data/sources-search-filter-bar";
import { DataPreviewDrawer } from "@/components/data/data-preview-drawer";
import { useDataSourcesStore } from "@/stores/data-sources-store";
import type { Source } from "@/lib/mock/generators";

export default function ConnectionsPage() {
  const data = useDataSourcesStore((s) => s.data);
  const searchQuery = useDataSourcesStore((s) => s.searchQuery);
  const filters = useDataSourcesStore((s) => s.filters);
  const sortBy = useDataSourcesStore((s) => s.sortBy);
  const page = useDataSourcesStore((s) => s.page);
  const pageSize = useDataSourcesStore((s) => s.pageSize);
  const setPage = useDataSourcesStore((s) => s.setPage);
  const setPageSize = useDataSourcesStore((s) => s.setPageSize);
  const remove = useDataSourcesStore((s) => s.remove);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewSource, setPreviewSource] = useState<Source | null>(null);

  const openPreview = useCallback((source: Source) => {
    setPreviewSource(source);
    setPreviewOpen(true);
  }, []);

  const closePreview = useCallback(() => {
    setPreviewOpen(false);
  }, []);

  const filteredSorted = useMemo(() => {
    let result = [...data];

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter((s) => s.name.toLowerCase().includes(q));
    }
    if (filters.status && filters.status !== "all") {
      result = result.filter((s) => s.status === filters.status);
    }
    if (filters.connectorType && filters.connectorType !== "all") {
      result = result.filter((s) => s.connectorType === filters.connectorType);
    }
    if (filters.owner && filters.owner !== "all") {
      result = result.filter((s) => s.owner === filters.owner);
    }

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
          Connections
        </h1>
        <button
          type="button"
          className="flex items-center gap-2 bg-primary text-on-primary px-4 py-2.5 font-headline text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
        >
          <Icon name="add" size={20} />
          New Connection
        </button>
      </div>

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

      <h2 className="border-l-4 border-primary pl-3 py-2 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
        Active Connections
      </h2>

      {filteredSorted.length === 0 ? (
        <div className="text-center py-12 text-on-surface-variant font-body text-[length:var(--text-body-md)]">
          No connections match the current criteria.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5 4xl:grid-cols-6 gap-4 mb-4">
            {paginatedData.map((source) => (
              <div
                key={source.id}
                className={`bg-surface-container-lowest p-5 flex flex-col gap-3 ${
                  source.status === "failed"
                    ? "border border-error-container shadow-[var(--shadow-error)]"
                    : "shadow-brutalist"
                }`}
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
                <div className="flex items-center gap-2 mt-auto pt-2 border-t border-outline-variant/50">
                  <PermissionGate resource="data.sources" action="edit">
                    <button
                      type="button"
                      className="p-1.5 text-on-surface-variant hover:text-primary transition-colors"
                      aria-label="Edit connection"
                    >
                      <Icon name="edit" size={16} />
                    </button>
                  </PermissionGate>
                  <PermissionGate resource="data.sources" action="delete">
                    <button
                      type="button"
                      onClick={() => remove(source.id)}
                      className="p-1.5 text-on-surface-variant hover:text-error transition-colors"
                      aria-label="Delete connection"
                    >
                      <Icon name="delete" size={16} />
                    </button>
                  </PermissionGate>
                  <PermissionGate resource="data.sources" action="execute">
                    <button
                      type="button"
                      className="p-1.5 text-on-surface-variant hover:text-primary transition-colors"
                      aria-label="Sync connection"
                    >
                      <Icon name="sync" size={16} />
                    </button>
                  </PermissionGate>

                  {/* Preview button */}
                  <button
                    type="button"
                    onClick={() => openPreview(source)}
                    className="ml-auto flex items-center gap-1 px-2.5 py-1 bg-surface-container-high text-on-surface-variant font-label text-[length:var(--text-label-sm)] uppercase tracking-widest hover:bg-surface-dim hover:text-on-surface transition-colors"
                    aria-label={`Preview data for ${source.name}`}
                  >
                    <Icon name="visibility" size={14} />
                    Preview
                  </button>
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

      <DataPreviewDrawer
        open={previewOpen}
        onClose={closePreview}
        title={previewSource?.name ?? ""}
        filterKey={previewSource?.connectorType ?? ""}
      />
    </div>
  );
}
