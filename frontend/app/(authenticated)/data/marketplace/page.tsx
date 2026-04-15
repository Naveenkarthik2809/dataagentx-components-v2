"use client";

import { useCallback, useMemo } from "react";
import { z } from "zod";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { Icon } from "@/components/ui/icon";
import { Pagination } from "@/components/ui/pagination";
import { useUrlState } from "@/hooks/use-url-state";
import { connectors } from "@/lib/mock/generators";

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(20),
});

export default function MarketplacePage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);

  const paginatedData = useMemo(() => {
    const start = (urlState.page - 1) * urlState.pageSize;
    return connectors.slice(start, start + urlState.pageSize);
  }, [urlState.page, urlState.pageSize]);

  const handlePageChange = useCallback((page: number) => setUrlState({ page }), [setUrlState]);
  const handlePageSizeChange = useCallback(
    (pageSize: number) => setUrlState({ pageSize, page: 1 }),
    [setUrlState],
  );

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />

      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">
        Connector Marketplace
      </h1>

      <h2 className="border-l-4 border-primary pl-3 py-2 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
        Available Connectors
      </h2>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-4">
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
              <button
                type="button"
                className="px-3 py-1 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest hover:opacity-90 transition-opacity"
              >
                {connector.status === "installed" ? "Configure" : "Install"}
              </button>
            </div>
          </div>
        ))}
      </div>

      <Pagination
        page={urlState.page}
        pageSize={urlState.pageSize}
        totalCount={connectors.length}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
      />
    </div>
  );
}
