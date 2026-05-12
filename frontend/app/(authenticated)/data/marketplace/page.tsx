"use client";

import { useCallback, useEffect, useMemo } from "react";
import { Icon } from "@/components/ui/icon";
import { ConnectorIcon } from "@/components/ui/connector-icon";
import { Pagination } from "@/components/ui/pagination";
import { MarketplaceSearchFilterBar } from "@/components/data/marketplace-search-filter-bar";
import { useConnectorsStore } from "@/stores/connectors-store";

export default function MarketplacePage() {
  const data = useConnectorsStore((s) => s.data);
  const searchQuery = useConnectorsStore((s) => s.searchQuery);
  const filters = useConnectorsStore((s) => s.filters);
  const sortBy = useConnectorsStore((s) => s.sortBy);
  const page = useConnectorsStore((s) => s.page);
  const pageSize = useConnectorsStore((s) => s.pageSize);
  const setPage = useConnectorsStore((s) => s.setPage);
  const setPageSize = useConnectorsStore((s) => s.setPageSize);
  const installingIds = useConnectorsStore((s) => s.installingIds);
  const installConnector = useConnectorsStore((s) => s.installConnector);
  const fetchConnectors = useConnectorsStore((s) => s.fetch);

  // Fetch connectors from backend on mount
  useEffect(() => {
    fetchConnectors();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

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
            {paginatedData.map((connector) => {
              const isInstalling = installingIds.includes(connector.id);

              return (
                <div
                  key={connector.id}
                  className="bg-surface-container-lowest border border-outline-variant shadow-sm p-3 flex flex-col gap-2"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 flex items-center justify-center bg-surface-container-high text-primary">
                      <ConnectorIcon connectorName={connector.name} size={24} />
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

                  <p className="font-body text-xs text-on-surface-variant flex-1">
                    {connector.description}
                  </p>

                  <div className="flex items-center justify-between pt-2 border-t border-outline-variant/50">
                    {connector.status === "installed" ? (
                      <span className="px-2 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest bg-primary text-on-primary">
                        Installed
                      </span>
                    ) : connector.status === "deprecated" ? (
                      <span className="px-2 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest bg-error-container text-on-error-container">
                        Deprecated
                      </span>
                    ) : isInstalling ? (
                      <span className="flex items-center gap-1.5 px-2 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest bg-tertiary/10 text-tertiary">
                        <Icon name="progress_activity" size={14} className="animate-spin" />
                        Installing...
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => installConnector(connector.id)}
                        className="flex items-center gap-1.5 px-3 py-1 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest bg-primary text-on-primary hover:bg-primary/90 transition-colors shadow-brutalist hover:shadow-none hover:translate-x-0.5 hover:translate-y-0.5"
                      >
                        <Icon name="download" size={14} />
                        Install
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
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
