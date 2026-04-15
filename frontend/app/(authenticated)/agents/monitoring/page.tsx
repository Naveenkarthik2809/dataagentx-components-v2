"use client";

import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { MetricCard } from "@/components/ui/metric-card";
import { Icon } from "@/components/ui/icon";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { agents } from "@/lib/mock/generators";
import { mockId, daysAgo } from "@/lib/mock/generators/helpers";

const totalRuns = agents.reduce((sum, a) => sum + a.totalRuns, 0);
const avgSuccessRate = Math.round(agents.reduce((sum, a) => sum + a.successRate, 0) / agents.length);
const avgLatency = 245;
const totalTokens = 1_847_320;

interface AgentRun {
  id: string;
  agentName: string;
  status: "success" | "failed" | "running";
  duration: string;
  tokensUsed: number;
  timestamp: string;
}

const recentRuns: AgentRun[] = Array.from({ length: 8 }, (_, i) => ({
  id: mockId("arun"),
  agentName: agents[i % agents.length].name,
  status: (["success", "success", "success", "failed", "running"] as AgentRun["status"][])[i % 5],
  duration: `${(0.5 + i * 0.3).toFixed(1)}s`,
  tokensUsed: 500 + i * 234,
  timestamp: daysAgo(i % 3),
}));

const runStatusMap: Record<string, StatusType> = {
  success: "healthy",
  failed: "failed",
  running: "running",
};

export default function AgentMonitoringPage() {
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
        {recentRuns.map((run) => (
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
    </div>
  );
}
