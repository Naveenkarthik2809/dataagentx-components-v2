"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { Icon } from "@/components/ui/icon";
import { StatusBadge } from "@/components/ui/status-badge";
import { useDataSourcesStore } from "@/stores/data-sources-store";
import { sources, pipelines, agents, pipelineRuns } from "@/lib/mock/generators";

/* ── Quick-action definitions ── */
const quickActions = [
  { label: "Create Pipeline", icon: "add_circle", href: "/pipelines/builder", color: "bg-primary text-on-primary" },
  { label: "Add Source", icon: "database", href: "/data/connections", color: "bg-secondary text-on-primary" },
  { label: "Add Semantic Model", icon: "schema", href: "/models/semantic/builder", color: "bg-tertiary-container text-on-primary" },
  { label: "Add Domain Model", icon: "category", href: "/models/domain-models", color: "bg-primary-container text-on-primary-container" },
  { label: "Deploy Agent", icon: "smart_toy", href: "/agents/builder", color: "bg-primary text-on-primary" },
  { label: "View Reports", icon: "assessment", href: "/reports/explorer", color: "bg-secondary text-on-primary" },
];

/* ── Mock weekly pipeline-run data for the chart ── */
const weeklyRuns = [
  { day: "Mon", success: 42, failed: 3 },
  { day: "Tue", success: 38, failed: 5 },
  { day: "Wed", success: 51, failed: 2 },
  { day: "Thu", success: 47, failed: 4 },
  { day: "Fri", success: 55, failed: 1 },
  { day: "Sat", success: 30, failed: 0 },
  { day: "Sun", success: 22, failed: 1 },
];

/* ── Mock recent pipeline runs ── */
const recentRuns = pipelineRuns.slice(0, 5);

export default function DashboardPage() {
  const router = useRouter();
  const { fetch: fetchSources } = useDataSourcesStore();

  useEffect(() => {
    fetchSources({ page: 1, pageSize: 20 });
  }, [fetchSources]);

  const totalSources = sources.length;
  const activePipelines = pipelines.filter((p) => p.status === "active").length;
  const totalAgentRuns = agents.reduce((sum, a) => sum + a.totalRuns, 0);
  const dataQuality = 94.7;
  const successRate = pipelines.length
    ? Math.round(pipelines.reduce((s, p) => s + p.successRate, 0) / pipelines.length)
    : 0;

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />

      {/* ── Header row ── */}
      <div className="flex items-end justify-between mb-8">
        <div>
          <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface leading-tight">
            Dashboard
          </h1>
          <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant mt-1">
            Your data platform at a glance
          </p>
        </div>
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
          Last 7 days
        </span>
      </div>

      {/* ── Hero Metrics — large, trust-building numbers ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
        <HeroMetric
          label="Total Sources"
          value={totalSources}
          icon="storage"
          trend="up"
          trendValue="+3"
          sparkData={[12, 14, 16, 18, 20, 22, totalSources]}
        />
        <HeroMetric
          label="Active Pipelines"
          value={activePipelines}
          icon="hub"
          trend="up"
          trendValue="+2"
          sparkData={[8, 9, 10, 11, 12, activePipelines]}
        />
        <HeroMetric
          label="Agent Runs"
          value={totalAgentRuns.toLocaleString()}
          icon="smart_toy"
          trend="up"
          trendValue="+12%"
          sparkData={[2000, 2500, 3000, 3500, 4000, totalAgentRuns]}
        />
        <HeroMetric
          label="Data Quality"
          value={`${dataQuality}%`}
          icon="verified"
          trend="neutral"
          trendValue="0.1%"
          sparkData={[93, 94, 94.2, 94.5, 94.7]}
          accent
        />
        <HeroMetric
          label="Success Rate"
          value={`${successRate}%`}
          icon="check_circle"
          trend="up"
          trendValue="+2%"
          sparkData={[88, 89, 90, 91, 92, successRate]}
          accent
        />
      </div>

      {/* ── AI Insight Banner ── */}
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

      {/* ── Chart + Recent Runs — two-column trust section ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 mb-8">
        {/* Weekly pipeline runs bar chart */}
        <div className="lg:col-span-2 bg-surface-container-lowest border border-outline-variant shadow-brutalist p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="font-headline text-[length:var(--text-title-md)] text-on-surface">
              Pipeline Runs — This Week
            </h2>
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                <span className="inline-block w-3 h-3 bg-primary" /> Success
              </span>
              <span className="flex items-center gap-1.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                <span className="inline-block w-3 h-3 bg-error" /> Failed
              </span>
            </div>
          </div>
          <WeeklyBarChart data={weeklyRuns} />
        </div>

        {/* Recent pipeline runs list */}
        <div className="bg-surface-container-lowest border border-outline-variant shadow-brutalist p-6 flex flex-col">
          <h2 className="font-headline text-[length:var(--text-title-md)] text-on-surface mb-4">
            Recent Runs
          </h2>
          <div className="flex flex-col gap-3 flex-1">
            {recentRuns.map((run) => (
              <div
                key={run.id}
                className="flex items-center justify-between py-2 border-b border-outline-variant last:border-b-0"
              >
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="font-body text-[length:var(--text-body-md)] text-on-surface truncate">
                    {run.pipelineName}
                  </span>
                  <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant uppercase tracking-widest">
                    {run.duration} · {run.recordsProcessed.toLocaleString()} rows
                  </span>
                </div>
                <StatusBadge
                  status={
                    run.status === "success"
                      ? "healthy"
                      : run.status === "failed"
                        ? "failed"
                        : run.status === "running"
                          ? "running"
                          : "stopped"
                  }
                  label={run.status}
                />
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => router.push("/pipelines/dashboard")}
            className="mt-4 font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-primary hover:text-on-surface transition-colors flex items-center gap-1 self-end"
          >
            View all runs
            <Icon name="arrow_forward" size={16} />
          </button>
        </div>
      </div>

      {/* ── Quick Actions ── */}
      <div className="mb-8">
        <h2 className="border-l-4 border-primary pl-3 py-2 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
          Quick Actions
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {quickActions.map((action) => (
            <a
              key={action.label}
              href={action.href}
              className="group flex flex-col items-center gap-3 p-5 bg-surface-container-lowest border border-outline-variant shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 hover:shadow-none transition-all"
            >
              <span className={`flex items-center justify-center w-11 h-11 ${action.color} transition-transform group-hover:scale-110`}>
                <Icon name={action.icon} size={24} />
              </span>
              <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface text-center leading-snug">
                {action.label}
              </span>
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   Sub-components
   ═══════════════════════════════════════════════════════════════════════════ */

/* ── Hero Metric Card ── */
interface HeroMetricProps {
  label: string;
  value: string | number;
  icon: string;
  trend: "up" | "down" | "neutral";
  trendValue: string;
  sparkData: number[];
  accent?: boolean;
}

function HeroMetric({ label, value, icon, trend, trendValue, sparkData, accent }: HeroMetricProps) {
  const trendConfig = {
    up: { icon: "trending_up", color: "text-tertiary" },
    down: { icon: "trending_down", color: "text-error" },
    neutral: { icon: "trending_flat", color: "text-on-surface-variant" },
  }[trend];

  return (
    <div className="bg-surface-container-lowest border border-outline-variant shadow-brutalist p-5 flex flex-col gap-4 transition-all hover:-translate-y-0.5 hover:translate-x-0.5 hover:shadow-none">
      {/* Icon + label */}
      <div className="flex items-center gap-2">
        <span className={`flex items-center justify-center w-8 h-8 ${accent ? "bg-primary text-on-primary" : "bg-surface-container-high text-primary"}`}>
          <Icon name={icon} size={18} />
        </span>
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
          {label}
        </span>
      </div>

      {/* Big value */}
      <span className="font-headline text-[length:var(--text-headline-md)] text-on-surface leading-none">
        {value}
      </span>

      {/* Sparkline + trend */}
      <div className="flex items-end justify-between gap-2">
        <MiniSparkline data={sparkData} />
        <span className={`inline-flex items-center gap-1 font-label text-[length:var(--text-label-sm)] ${trendConfig.color}`}>
          <Icon name={trendConfig.icon} size={14} />
          {trendValue}
        </span>
      </div>
    </div>
  );
}

/* ── Mini Sparkline ── */
function MiniSparkline({ data }: { data: number[] }) {
  const max = Math.max(...data);
  const min = Math.min(...data);
  const range = max - min || 1;
  const h = 28;
  const w = 64;
  const step = w / (data.length - 1);

  const points = data
    .map((v, i) => `${i * step},${h - ((v - min) / range) * h}`)
    .join(" ");

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="text-primary" aria-hidden="true">
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

/* ── Weekly Bar Chart (pure SVG) ── */
function WeeklyBarChart({ data }: { data: { day: string; success: number; failed: number }[] }) {
  const maxVal = Math.max(...data.map((d) => d.success + d.failed));
  const chartH = 180;
  const barW = 32;
  const gap = 24;
  const totalW = data.length * (barW * 2 + gap) - gap + 40;

  return (
    <svg
      viewBox={`0 0 ${totalW} ${chartH + 30}`}
      className="w-full"
      aria-label="Weekly pipeline runs bar chart"
      role="img"
    >
      {/* Grid lines */}
      {[0, 0.25, 0.5, 0.75, 1].map((pct) => (
        <line
          key={pct}
          x1={30}
          y1={chartH - pct * chartH}
          x2={totalW}
          y2={chartH - pct * chartH}
          stroke="var(--color-outline-variant)"
          strokeWidth="0.5"
          strokeDasharray="4 4"
        />
      ))}

      {data.map((d, i) => {
        const x = 40 + i * (barW * 2 + gap);
        const successH = maxVal ? (d.success / maxVal) * chartH : 0;
        const failedH = maxVal ? (d.failed / maxVal) * chartH : 0;

        return (
          <g key={d.day}>
            {/* Success bar */}
            <rect
              x={x}
              y={chartH - successH}
              width={barW}
              height={successH}
              fill="var(--color-primary)"
              className="transition-all"
            />
            {/* Failed bar */}
            <rect
              x={x + barW + 2}
              y={chartH - failedH}
              width={barW}
              height={failedH}
              fill="var(--color-error)"
              className="transition-all"
            />
            {/* Day label */}
            <text
              x={x + barW}
              y={chartH + 18}
              textAnchor="middle"
              className="font-label"
              fill="var(--color-on-surface-variant)"
              fontSize="10"
              fontWeight="600"
              letterSpacing="0.08em"
            >
              {d.day.toUpperCase()}
            </text>
            {/* Count label */}
            <text
              x={x + barW / 2}
              y={chartH - successH - 6}
              textAnchor="middle"
              fill="var(--color-on-surface-variant)"
              fontSize="9"
              fontWeight="500"
            >
              {d.success}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
