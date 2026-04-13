"use client";

import { useCallback, useMemo } from "react";
import { z } from "zod";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { Pagination } from "@/components/ui/pagination";
import { Icon } from "@/components/ui/icon";
import { Fab } from "@/components/ui/fab";
import { useUrlState } from "@/hooks/use-url-state";
import { agents } from "@/lib/mock/generators";
import { useRouter } from "next/navigation";

const statusMap: Record<string, StatusType> = {
  active: "healthy",
  inactive: "stopped",
  error: "failed",
};

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(12),
});

export default function AgentLibraryPage() {
  const router = useRouter();
  const [urlState, setUrlState] = useUrlState(urlSchema);

  const paginatedData = useMemo(() => {
    const start = (urlState.page - 1) * urlState.pageSize;
    return agents.slice(start, start + urlState.pageSize);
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
        Agent Library
      </h1>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-4">
        {paginatedData.map((agent) => (
          <div key={agent.id} className="bg-surface-container-lowest shadow-brutalist p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <StatusBadge status={statusMap[agent.status] ?? "pending"} label={agent.status} />
              <span className="px-2 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                {agent.modelName}
              </span>
            </div>
            <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">
              {agent.name}
            </span>
            <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
              {agent.description}
            </p>
            <div className="flex items-center justify-between mt-auto pt-2 border-t border-outline-variant/50">
              <div className="flex items-center gap-1 text-on-surface-variant">
                <Icon name="play_circle" size={14} />
                <span className="font-label text-[length:var(--text-label-sm)]">{agent.totalRuns} runs</span>
              </div>
              <span className="font-label text-[length:var(--text-label-sm)] text-tertiary">{agent.successRate}%</span>
            </div>
          </div>
        ))}
      </div>

      <Pagination
        page={urlState.page}
        pageSize={urlState.pageSize}
        totalCount={agents.length}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
      />

      <Fab label="New Agent" onClick={() => router.push("/agents/builder")} />
    </div>
  );
}
