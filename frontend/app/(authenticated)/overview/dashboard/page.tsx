"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { StatusBadge } from "@/components/ui/status-badge";
import { useDataSourcesStore } from "@/stores/data-sources-store";
import { usePipelinesStore } from "@/stores/pipelines-store";
import { useAgentsStore } from "@/stores/agents-store";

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

export default function DashboardPage() {
  const router = useRouter();
  const { fetch: fetchSources, data: rawSourcesData } = useDataSourcesStore();
  const { fetch: fetchPipelines, data: rawPipelinesData } = usePipelinesStore();
  const { fetch: fetchAgents, data: rawAgentsData } = useAgentsStore();

  const sourcesData = Array.isArray(rawSourcesData) ? rawSourcesData : [];
  const pipelinesData = Array.isArray(rawPipelinesData) ? rawPipelinesData : [];
  const agentsData = Array.isArray(rawAgentsData) ? rawAgentsData : [];

  useEffect(() => {
    fetchSources({ page: 1, pageSize: 20 });
    fetchPipelines();
    fetchAgents();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const totalSources = sourcesData.length ;
  const activePipelines = pipelinesData.filter((p) => p.status === "ACTIVE").length;
  const totalAgentRuns = agentsData.reduce((sum, a) => sum + (a.totalRuns ?? 0), 0);
  const dataQuality = 94.7;
  const successRate = pipelinesData.length
    ? Math.round(pipelinesData.reduce((s, p) => s + (p.successRate ?? 0), 0) / pipelinesData.length)
    : 0;

  return (
    <div className="p-[var(--content-padding)]">
      <span className="inline-block font-label text-sm text-on-surface-variant mb-8">
        Last 7 days
      </span>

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
        />
        <HeroMetric
          label="Success Rate"
          value={`${successRate}%`}
          icon="check_circle"
          trend="up"
          trendValue="+2%"
          sparkData={[88, 89, 90, 91, 92, successRate]}
        />
      </div>

      {/* ── Chart + Recent Runs — two-column trust section ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 mb-8">
        {/* Weekly pipeline runs bar chart */}
        <div className="lg:col-span-2 bg-surface-container-lowest border border-outline-variant rounded-2xl shadow-card p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="font-headline text-[length:var(--text-title-md)] font-semibold text-on-surface">
              Pipeline Runs — This Week
            </h2>
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1.5 font-label text-[length:var(--text-label-md)] text-on-surface-variant">
                <span className="inline-block w-2.5 h-2.5 bg-brand rounded-sm" /> Success
              </span>
              <span className="flex items-center gap-1.5 font-label text-[length:var(--text-label-md)] text-on-surface-variant">
                <span className="inline-block w-2.5 h-2.5 bg-error rounded-sm" /> Failed
              </span>
            </div>
          </div>
          <WeeklyBarChart data={weeklyRuns} />
        </div>

        {/* Recent pipelines list */}
        <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl shadow-card p-6 flex flex-col">
          <h2 className="font-headline text-[length:var(--text-title-md)] font-semibold text-on-surface mb-4">
            Recent Pipelines
          </h2>
          <div className="flex flex-col gap-1 flex-1">
            {pipelinesData.slice(0, 5).map((pipeline) => (
              <div
                key={pipeline.id}
                className="flex items-center justify-between py-2.5 px-3 rounded-xl hover:bg-surface-container-low transition-colors"
              >
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="font-body text-[length:var(--text-body-md)] font-medium text-on-surface truncate">
                    {pipeline.name}
                  </span>
                  <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                    {pipeline.avgDuration} · {pipeline.schedule}
                  </span>
                </div>
                <StatusBadge
                  status={
                    pipeline.status === "ACTIVE"
                      ? "healthy"
                      : pipeline.status === "DEPRECATED"
                        ? "failed"
                        : "pending"
                  }
                  label={pipeline.status.toLowerCase()}
                />
              </div>
            ))}
            {pipelinesData.length === 0 && (
              <span className="text-sm text-on-surface-variant text-center py-4">No pipelines yet</span>
            )}
          </div>
          <button
            type="button"
            onClick={() => router.push("/pipelines/dashboard")}
            className="mt-4 font-label text-[length:var(--text-label-md)] text-accent hover:text-on-surface transition-colors flex items-center gap-1 self-end"
          >
            View all runs
            <Icon name="arrow_forward" size={16} />
          </button>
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
}

function HeroMetric({ label, value, icon, trend, trendValue, sparkData }: HeroMetricProps) {
  const trendConfig = {
    up: { icon: "trending_up", color: "text-emerald-600 bg-emerald-50" },
    down: { icon: "trending_down", color: "text-error bg-error/10" },
    neutral: { icon: "trending_flat", color: "text-on-surface-variant bg-surface-container-high" },
  }[trend];

  return (
    <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl shadow-card hover:shadow-card-hover transition-shadow p-4 flex flex-col gap-3">
      {/* Icon + label */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="flex items-center justify-center w-8 h-8 bg-brand-muted text-brand rounded-lg">
            <Icon name={icon} size={18} />
          </span>
          <span className="font-label text-[length:var(--text-label-md)] text-on-surface-variant">
            {label}
          </span>
        </div>
        <span className={`inline-flex items-center gap-0.5 px-2 py-0.5 font-label text-[length:var(--text-label-sm)] font-semibold rounded-full ${trendConfig.color}`}>
          <Icon name={trendConfig.icon} size={12} />
          {trendValue}
        </span>
      </div>

      {/* Big value + sparkline */}
      <div className="flex items-end justify-between">
        <span className="font-headline text-[length:var(--text-headline-md)] text-on-surface leading-none font-semibold">
          {value}
        </span>
        <MiniSparkline data={sparkData} />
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
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="text-brand" aria-hidden="true">
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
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
              rx="4"
              fill="var(--color-brand)"
              className="transition-all"
            />
            {/* Failed bar */}
            <rect
              x={x + barW + 2}
              y={chartH - failedH}
              width={barW}
              height={failedH}
              rx="4"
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
