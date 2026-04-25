"use client";

import { useCallback, useMemo } from "react";
import { z } from "zod";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { MetricCard } from "@/components/ui/metric-card";
import { Pagination } from "@/components/ui/pagination";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { useUrlState } from "@/hooks/use-url-state";
import { agents } from "@/lib/mock/generators";
import { useAgentRunsStore } from "@/stores/agent-runs-store";

const totalRuns = agents.reduce((sum, a) => sum + a.totalRuns, 0);
const avgSuccessRate = Math.round(agents.reduce((sum, a) => sum + a.successRate, 0) / agents.length);
const avgLatency = 245;
const totalTokens = 1_847_320;

const runStatusMap: Record<string, StatusType> = {
  success: "healthy",
  failed: "failed",
  running: "running",
};

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(10),
});

export default function AgentMonitoringPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);
  const runsData = useAgentRunsStore((s) => s.data);

  const paginatedRuns = useMemo(() => {
    const start = (urlState.page - 1) * urlState.pageSize;
    return runsData.slice(start, start + urlState.pageSize);
  }, [urlState.page, urlState.pageSize, runsData]);

  const handlePageChange = useCallback((page: number) => setUrlState({ page }), [setUrlState]);
  const handlePageSizeChange = useCallback(
    (pageSize: number) => setUrlState({ pageSize, page: 1 }),
    [setUrlState],
  );

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-8">
        Agent Monitoring
      </h1>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <MetricCard
          label="Total Runs"
          value={totalRuns.toLocaleString()}
          trend="up"
          trendValue="+8%"
          sparklineData={[3000, 3500, 4000, 4500, 5000, totalRuns]}
        />
        <MetricCard
          label="Success Rate"
          value={`${avgSuccessRate}%`}
          trend="up"
          trendValue="+1.2%"
          sparklineData={[90, 91, 92, 93, avgSuccessRate]}
        />
        <MetricCard
          label="Avg Latency"
          value={`${avgLatency}ms`}
          trend="down"
          trendValue="-15ms"
          sparklineData={[300, 280, 270, 260, avgLatency]}
        />
        <MetricCard
          label="Token Usage"
          value={totalTokens.toLocaleString()}
          trend="up"
          trendValue="+12%"
          sparklineData={[1200000, 1400000, 1600000, totalTokens]}
        />
      </div>

      {/* Recent runs */}
      <h2 className="border-l-4 border-primary pl-3 py-2 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
        Recent Agent Runs
      </h2>
      <div className="space-y-2">
        {paginatedRuns.map((run) => (
          <div key={run.id} className="bg-surface-container-lowest shadow-brutalist p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <StatusBadge status={runStatusMap[run.status] ?? "pending"} label={run.status} />
              <span className="font-headline text-[length:var(--text-title-sm)] text-on-surface">{run.agentName}</span>
            </div>
            <div className="flex items-center gap-4">
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                {run.duration}
              </span>
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                {run.tokensUsed.toLocaleString()} tokens
              </span>
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                {new Date(run.timestamp).toLocaleDateString()}
              </span>
            </div>
          </div>
        ))}
      </div>

      <Pagination
        page={urlState.page}
        pageSize={urlState.pageSize}
        totalCount={runsData.length}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
      />
    </div>
  );
}
