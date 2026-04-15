"use client";

import { useEffect } from "react";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { MetricCard } from "@/components/ui/metric-card";
import { Icon } from "@/components/ui/icon";
import { useDataSourcesStore } from "@/stores/data-sources-store";
import { sources } from "@/lib/mock/generators";
import { pipelines, agents } from "@/lib/mock/generators";

const quickActions = [
  { label: "Create Pipeline", icon: "add_circle", href: "/pipelines/builder" },
  { label: "Add Source", icon: "database", href: "/overview/connect-source" },
  { label: "Deploy Agent", icon: "smart_toy", href: "/agents/builder" },
  { label: "View Reports", icon: "assessment", href: "/reports/explorer" },
];

export default function DashboardPage() {
  const { fetch: fetchSources } = useDataSourcesStore();

  useEffect(() => {
    fetchSources({ page: 1, pageSize: 20 });
  }, [fetchSources]);

  const totalSources = sources.length;
  const activePipelines = pipelines.filter((p) => p.status === "active").length;
  const totalAgentRuns = agents.reduce((sum, a) => sum + a.totalRuns, 0);
  const dataQuality = 94.7;

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />

      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-8">
        Dashboard
      </h1>

      {/* Bento metric grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <MetricCard
          label="Total Sources"
          value={totalSources}
          trend="up"
          trendValue="+3"
          sparklineData={[12, 14, 16, 18, 20, 22, totalSources]}
        />
        <MetricCard
          label="Active Pipelines"
          value={activePipelines}
          trend="up"
          trendValue="+2"
          sparklineData={[8, 9, 10, 11, 12, activePipelines]}
        />
        <MetricCard
          label="Agent Runs (Total)"
          value={totalAgentRuns.toLocaleString()}
          trend="up"
          trendValue="+12%"
          sparklineData={[2000, 2500, 3000, 3500, 4000, totalAgentRuns]}
        />
        <MetricCard
          label="Data Quality"
          value={`${dataQuality}%`}
          trend="neutral"
          trendValue="0.1%"
          sparklineData={[93, 94, 94.2, 94.5, 94.7]}
        />
      </div>

      {/* AI Insight Banner */}
      <div className="bg-primary text-on-primary p-6 shadow-brutalist mb-8">
        <div className="flex items-start gap-3">
          <Icon name="auto_awesome" size={24} />
          <div className="flex flex-col gap-1">
            <span className="font-headline text-[length:var(--text-title-md)]">
              AI Insight
            </span>
            <p className="font-body text-[length:var(--text-body-md)] opacity-90">
              Your Snowflake pipeline has shown a 15% increase in processing time over the last week.
              Consider optimizing the transform step or scaling compute resources.
            </p>
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <h2 className="border-l-4 border-primary pl-3 py-2 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
        Quick Actions
      </h2>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {quickActions.map((action) => (
          <a
            key={action.label}
            href={action.href}
            className="flex flex-col items-center gap-3 p-6 bg-surface-container-lowest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
          >
            <Icon name={action.icon} size={32} className="text-primary" />
            <span className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-on-surface text-center">
              {action.label}
            </span>
          </a>
        ))}
      </div>
    </div>
  );
}
