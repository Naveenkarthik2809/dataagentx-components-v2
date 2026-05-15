"use client";

import { useCallback, useEffect, useMemo } from "react";
import { z } from "zod";
import { Icon } from "@/components/ui/icon";
import { Pagination } from "@/components/ui/pagination";
import { useUrlState } from "@/hooks/use-url-state";
import { useReportsStore } from "@/stores/reports-store";

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(12),
});

export default function DashboardsPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);
  const reports = useReportsStore((s) => s.data);
  const fetchReports = useReportsStore((s) => s.fetch);

  useEffect(() => {
    fetchReports();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const dashboards = useMemo(() => reports.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.dataset,
    isPublic: r.type === "chart",
    widgetCount: Math.floor(Math.random() * 10) + 2,
    owner: r.owner,
    lastViewedAt: r.lastRunAt,
  })), [reports]);

  const paginatedData = useMemo(() => {
    const start = (urlState.page - 1) * urlState.pageSize;
    return dashboards.slice(start, start + urlState.pageSize);
  }, [dashboards, urlState.page, urlState.pageSize]);

  const handlePageChange = useCallback((page: number) => setUrlState({ page }), [setUrlState]);
  const handlePageSizeChange = useCallback(
    (pageSize: number) => setUrlState({ pageSize, page: 1 }),
    [setUrlState],
  );

  return (
    <div className="p-[var(--content-padding)]">
      <h2 className="border-l-4 border-primary pl-3 py-2 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
        All Dashboards
      </h2>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-4">
        {paginatedData.map((d) => (
          <div key={d.id} className="bg-surface-container-lowest border border-outline-variant shadow-sm p-3 flex flex-col gap-2">
            <div className="flex items-start justify-between">
              <h3 className="font-headline text-[length:var(--text-title-sm)] text-on-surface">
                {d.name}
              </h3>
              {d.isPublic && (
                <span className="px-2 py-0.5 bg-tertiary text-on-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest">
                  Public
                </span>
              )}
            </div>
            <p className="font-body text-xs text-on-surface-variant line-clamp-2">
              {d.description}
            </p>
            <div className="flex items-center gap-3 mt-auto">
              <span className="flex items-center gap-1 font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                <Icon name="widgets" size={14} />
                {d.widgetCount} widgets
              </span>
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                {d.owner.split("@")[0]}
              </span>
            </div>
            <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
              Viewed {new Date(d.lastViewedAt).toLocaleDateString()}
            </span>
          </div>
        ))}
      </div>

      <Pagination
        page={urlState.page}
        pageSize={urlState.pageSize}
        totalCount={dashboards.length}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
      />
    </div>
  );
}
