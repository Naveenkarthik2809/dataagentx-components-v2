"use client";

import { useCallback } from "react";
import { z } from "zod";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { Icon } from "@/components/ui/icon";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { Pagination } from "@/components/ui/pagination";
import { Fab } from "@/components/ui/fab";
import { LoadingSkeleton } from "@/components/ui/loading-skeleton";
import { useUrlState } from "@/hooks/use-url-state";
import { destinations } from "@/lib/mock/generators";
import { useMemo } from "react";

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(20),
});

const statusMap: Record<string, StatusType> = {
  active: "healthy",
  inactive: "stopped",
  error: "failed",
};

export default function DestinationsPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);

  const paginatedData = useMemo(() => {
    const start = (urlState.page - 1) * urlState.pageSize;
    return destinations.slice(start, start + urlState.pageSize);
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
        Destinations
      </h1>

      <h2 className="border-l-4 border-primary pl-3 py-2 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
        Active Destinations
      </h2>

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
        page={urlState.page}
        pageSize={urlState.pageSize}
        totalCount={destinations.length}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
      />

      <Fab label="New Destination" onClick={() => {}} />
    </div>
  );
}
