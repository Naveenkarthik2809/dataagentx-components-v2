"use client";

import { useCallback, useMemo, useState } from "react";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { Icon } from "@/components/ui/icon";
import { Pagination } from "@/components/ui/pagination";
import { MarketplaceSearchFilterBar } from "@/components/data/marketplace-search-filter-bar";
import { DataPreviewDrawer } from "@/components/data/data-preview-drawer";
import { useConnectorsStore } from "@/stores/connectors-store";
import type { Connector } from "@/lib/mock/generators/connectors";

export default function MarketplacePage() {
  const data = useConnectorsStore((s) => s.data);
  const searchQuery = useConnectorsStore((s) => s.searchQuery);
  const filters = useConnectorsStore((s) => s.filters);
  const sortBy = useConnectorsStore((s) => s.sortBy);
  const page = useConnectorsStore((s) => s.page);
  const pageSize = useConnectorsStore((s) => s.pageSize);
  const setPage = useConnectorsStore((s) => s.setPage);
  const setPageSize = useConnectorsStore((s) => s.setPageSize);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewConnector, setPreviewConnector] = useState<Connector | null>(null);

  const openPreview = useCallback((connector: Connector) => {
    setPreviewConnector(connector);
    setPreviewOpen(true);
  }, []);

  const closePreview = useCallback(() => {
    setPreviewOpen(false);
  }, []);

  // Client-side filter pipeline: search → categorical filters → sort
  const filteredSorted = useMemo(() => {
    let result = [...data];

    // 1. Search filter (name + description, case-insensitive)
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.description?.toLowerCase().includes(q) ?? false),
      );
    }

    // 2. Categorical filters
    if (filters.category && filters.category !== "all") {
      result = result.filter((c) => c.category === filters.category);
    }
    if (filters.status && filters.status !== "all") {
      result = result.filter((c) => c.status === filters.status);
    }

    // 3. Sort
    result.sort((a, b) => {
      switch (sortBy) {
        case "nameDesc":
          return b.name.localeCompare(a.name);
        case "nameAsc":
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

      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">
        Connector Marketplace
      </h1>

      <MarketplaceSearchFilterBar />

      <h2 className="border-l-4 border-primary pl-3 py-2 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
        Available Connectors
      </h2>

      {filteredSorted.length === 0 ? (
        <div className="text-center py-12 text-on-surface-variant font-body text-[length:var(--text-body-md)]">
          No connectors match the current criteria.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5 4xl:grid-cols-6 gap-4 mb-4">
            {paginatedData.map((connector) => (
              <div
                key={connector.id}
                className="bg-surface-container-lowest shadow-brutalist p-5 flex flex-col gap-3 hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 flex items-center justify-center bg-surface-container-high">
                    <Icon name={connector.icon} size={24} className="text-primary" />
                  </div>
                  <div className="flex flex-col">
                    <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">
                      {connector.name}
                    </span>
                    <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                      {connector.category} · v{connector.version}
                    </span>
                  </div>
                </div>

                <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant flex-1">
                  {connector.description}
                </p>

                <div className="flex items-center justify-between pt-2 border-t border-outline-variant/50">
                  <span
                    className={`px-2 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest ${
                      connector.status === "installed"
                        ? "bg-primary text-on-primary"
                        : connector.status === "deprecated"
                          ? "bg-error-container text-on-error-container"
                          : "bg-surface-container-high text-on-surface-variant"
                    }`}
                  >
                    {connector.status}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openPreview(connector)}
                      className="px-3 py-1 bg-surface-container-high text-on-surface-variant font-label text-[length:var(--text-label-sm)] uppercase tracking-widest hover:bg-surface-dim hover:text-on-surface transition-colors"
                    >
                      Preview
                    </button>
                    <button
                      type="button"
                      className="px-3 py-1 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest hover:opacity-90 transition-opacity"
                    >
                      {connector.status === "installed" ? "Configure" : "Install"}
                    </button>
                  </div>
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
        title={previewConnector?.name ?? ""}
        filterKey={previewConnector?.name ?? ""}
      />
    </div>
  );
}
