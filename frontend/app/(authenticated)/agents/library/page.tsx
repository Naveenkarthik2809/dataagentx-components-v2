"use client";

import { useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { Pagination } from "@/components/ui/pagination";
import { Icon } from "@/components/ui/icon";
import { useUrlState } from "@/hooks/use-url-state";
import { useAgentsStore } from "@/stores/agents-store";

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
  const [urlState, setUrlState] = useUrlState(urlSchema);
  const router = useRouter();
  const agentsData = useAgentsStore((s) => s.data);

  const paginatedData = useMemo(() => {
    const start = (urlState.page - 1) * urlState.pageSize;
    return agentsData.slice(start, start + urlState.pageSize);
  }, [urlState.page, urlState.pageSize, agentsData]);

  const handlePageChange = useCallback((page: number) => setUrlState({ page }), [setUrlState]);
  const handlePageSizeChange = useCallback(
    (pageSize: number) => setUrlState({ pageSize, page: 1 }),
    [setUrlState],
  );

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <div className="flex items-center justify-between mb-6">
        <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface">
          Agent Library
        </h1>
        <button
          type="button"
          onClick={() => router.push("/agents/builder")}
          className="flex items-center gap-2 bg-primary text-on-primary px-4 py-2.5 font-headline text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
        >
          <Icon name="add" size={20} />
          New Agent
        </button>
      </div>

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
        totalCount={agentsData.length}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
      />
    </div>
  );
}
