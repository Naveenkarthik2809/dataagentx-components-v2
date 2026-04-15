"use client";

import { useEffect, useCallback } from "react";
import { z } from "zod";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { Icon } from "@/components/ui/icon";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { Pagination } from "@/components/ui/pagination";
import { Fab } from "@/components/ui/fab";
import { PermissionGate } from "@/components/ui/permission-gate";
import { LoadingSkeleton } from "@/components/ui/loading-skeleton";
import { useDataSourcesStore } from "@/stores/data-sources-store";
import { useUrlState } from "@/hooks/use-url-state";
import { useRouter } from "next/navigation";

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(20),
});

export default function SourcesPage() {
  const router = useRouter();
  const [urlState, setUrlState] = useUrlState(urlSchema);
  const { data: sources, loading, meta, fetch: fetchSources, remove } = useDataSourcesStore();

  useEffect(() => {
    fetchSources({ page: urlState.page, pageSize: urlState.pageSize });
  }, [fetchSources, urlState.page, urlState.pageSize]);

  const handlePageChange = useCallback((page: number) => setUrlState({ page }), [setUrlState]);
  const handlePageSizeChange = useCallback(
    (pageSize: number) => setUrlState({ pageSize, page: 1 }),
    [setUrlState],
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

      {/* Section header */}
      <h2 className="border-l-4 border-primary pl-3 py-2 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
        Active Sources
      </h2>

      {loading ? (
        <LoadingSkeleton variant="card" rows={6} />
      ) : (
        <>
          {/* Card grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-4">
            {sources.map((source) => (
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
              onClick={() => router.push("/overview/connect-source")}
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
            page={urlState.page}
            pageSize={urlState.pageSize}
            totalCount={meta?.totalCount ?? sources.length}
            onPageChange={handlePageChange}
            onPageSizeChange={handlePageSizeChange}
          />
        </>
      )}

      <Fab label="New Source" onClick={() => router.push("/overview/connect-source")} />
    </div>
  );
}
