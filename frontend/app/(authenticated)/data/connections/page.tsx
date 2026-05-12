"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { Pagination } from "@/components/ui/pagination";
import { SourcesSearchFilterBar } from "@/components/data/sources-search-filter-bar";
import { DataPreviewDrawer } from "@/components/data/data-preview-drawer";
import { ConnectionWizardPanel } from "@/components/data/connection-wizard/connection-wizard-panel";
import { useDataSourcesStore } from "@/stores/data-sources-store";
import { useConnectionWizardStore } from "@/stores/connection-wizard-store";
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
  const fetchSources = useDataSourcesStore((s) => s.fetch);

  // Fetch data sources from backend on mount
  useEffect(() => {
    fetchSources();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const isOpen = useConnectionWizardStore((s) => s.isOpen);
  const openWizard = useConnectionWizardStore((s) => s.openWizard);
  const openWizardForEdit = useConnectionWizardStore((s) => s.openWizardForEdit);
  const closeWizard = useConnectionWizardStore((s) => s.closeWizard);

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
      <div className="flex justify-end mb-6">
        <button
          type="button"
          onClick={openWizard}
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
                className={`bg-surface-container-lowest p-3 flex flex-col gap-2 ${
                  source.status === "failed"
                    ? "border border-error-container shadow-[var(--shadow-error)]"
                    : "border border-outline-variant shadow-sm"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                    {source.connectorType}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <StatusBadge status={source.status === "paused" ? "stopped" : source.status as StatusType} />
                    <button
                      type="button"
                      onClick={() => openWizardForEdit(source.id)}
                      className="p-1 text-on-surface-variant hover:text-primary hover:bg-primary/5 transition-colors border border-outline-variant/30"
                      aria-label={`Edit ${source.name}`}
                    >
                      <Icon name="open_in_new" size={14} />
                    </button>
                  </div>
                </div>

                <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">
                  {source.name}
                </span>

                <div className="flex items-center justify-between text-on-surface-variant">
                  <span className="font-label text-[length:var(--text-label-sm)]">
                    {source.transferRate ?? "—"}
                  </span>
                  <span className="font-label text-[length:var(--text-label-sm)]">
                    {source.recordCount?.toLocaleString() ?? "0"} records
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

      <DataPreviewDrawer
        open={previewOpen}
        onClose={closePreview}
        title={previewSource?.name ?? ""}
        filterKey={previewSource?.connectorType ?? ""}
      />

      <ConnectionWizardPanel open={isOpen} onClose={closeWizard} />
    </div>
  );
}
