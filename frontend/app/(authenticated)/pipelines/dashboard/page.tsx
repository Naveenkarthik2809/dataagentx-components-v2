"use client";

import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { MetricCard } from "@/components/ui/metric-card";
import { Icon } from "@/components/ui/icon";
import { pipelines, pipelineRuns } from "@/lib/mock/generators";

export default function PipelinesDashboardPage() {
  const totalPipelines = pipelines.length;
  const activeRuns = pipelineRuns.filter((r) => r.status === "running").length;
  const successRate = Math.round(
    (pipelineRuns.filter((r) => r.status === "success").length / pipelineRuns.length) * 100,
  );
  const avgDurationMin = Math.round(
    pipelineRuns.reduce((sum, r) => sum + parseInt(r.duration), 0) / pipelineRuns.length,
  );

  const recentRuns = pipelineRuns.slice(0, 5);

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-8">
        Pipeline Dashboard
      </h1>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <MetricCard
          label="Total Pipelines"
          value={totalPipelines}
          trend="up"
          trendValue="+3"
          sparklineData={[15, 17, 18, 19, 20, totalPipelines]}
        />
        <MetricCard
          label="Active Runs"
          value={activeRuns}
          trend="neutral"
          sparklineData={[2, 3, 4, 3, 2, activeRuns]}
        />
        <MetricCard
          label="Success Rate"
          value={`${successRate}%`}
          trend="up"
          trendValue="+2%"
          sparklineData={[88, 90, 91, 92, 93, successRate]}
        />
        <MetricCard
          label="Avg Duration"
          value={`${avgDurationMin}m`}
          trend="down"
          trendValue="-0.5m"
          sparklineData={[6, 5.5, 5, 4.8, 4.5, avgDurationMin]}
        />
      </div>

      {/* Recent runs */}
      <h2 className="border-l-4 border-primary pl-3 py-2 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
        Recent Runs
      </h2>
      <div className="space-y-2">
        {recentRuns.map((run) => (
          <div key={run.id} className="bg-surface-container-lowest shadow-brutalist p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Icon
                name={run.status === "success" ? "check_circle" : run.status === "failed" ? "error" : "play_circle"}
                filled
                size={20}
                className={run.status === "success" ? "text-tertiary" : run.status === "failed" ? "text-error" : "text-primary"}
              />
              <div>
                <span className="font-headline text-[length:var(--text-title-sm)] text-on-surface">{run.pipelineName}</span>
                <span className="ml-2 font-label text-[length:var(--text-label-sm)] text-on-surface-variant">{run.duration}</span>
              </div>
            </div>
            <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
              {run.recordsProcessed.toLocaleString()} records
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
