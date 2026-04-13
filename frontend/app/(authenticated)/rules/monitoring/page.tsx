"use client";

import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { MetricCard } from "@/components/ui/metric-card";
import { Icon } from "@/components/ui/icon";
import { rules } from "@/lib/mock/generators";

const totalEvaluations = 284_530;
const passRate = 94.2;
const violations = 16_482;
const activeRules = rules.filter((r) => r.status === "active").length;

const trendData = [
  { month: "Jul", evaluations: 38000, violations: 2800 },
  { month: "Aug", evaluations: 41000, violations: 2500 },
  { month: "Sep", evaluations: 43000, violations: 2200 },
  { month: "Oct", evaluations: 46000, violations: 2100 },
  { month: "Nov", evaluations: 50000, violations: 1900 },
  { month: "Dec", evaluations: 54000, violations: 1700 },
  { month: "Jan", evaluations: 52530, violations: 1600 },
];

export default function RuleMonitoringPage() {
  const maxEval = Math.max(...trendData.map((d) => d.evaluations));
  const width = 600;
  const height = 250;
  const padding = 40;
  const step = (width - padding * 2) / (trendData.length - 1);

  const evalPoints = trendData
    .map((d, i) => `${padding + i * step},${height - padding - (d.evaluations / maxEval) * (height - padding * 2)}`)
    .join(" ");
  const violPoints = trendData
    .map((d, i) => `${padding + i * step},${height - padding - (d.violations / maxEval) * (height - padding * 2)}`)
    .join(" ");

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-8">
        Rule Monitoring
      </h1>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <MetricCard
          label="Total Evaluations"
          value={totalEvaluations.toLocaleString()}
          trend="up"
          trendValue="+12%"
          sparklineData={trendData.map((d) => d.evaluations)}
        />
        <MetricCard
          label="Pass Rate"
          value={`${passRate}%`}
          trend="up"
          trendValue="+1.8%"
          sparklineData={[91, 92, 93, 93.5, 94, 94.2]}
        />
        <MetricCard
          label="Violations"
          value={violations.toLocaleString()}
          trend="down"
          trendValue="-8%"
          sparklineData={trendData.map((d) => d.violations)}
        />
        <MetricCard
          label="Active Rules"
          value={activeRules}
          trend="neutral"
        />
      </div>

      {/* Trend chart */}
      <div className="bg-surface-container-lowest shadow-brutalist p-5">
        <h2 className="border-l-4 border-primary pl-3 py-2 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
          Evaluation Trends
        </h2>
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
          <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} stroke="var(--color-outline-variant)" strokeWidth={1} />
          <line x1={padding} y1={padding} x2={padding} y2={height - padding} stroke="var(--color-outline-variant)" strokeWidth={1} />
          <polyline points={evalPoints} fill="none" stroke="var(--color-primary)" strokeWidth={2} />
          <polyline points={violPoints} fill="none" stroke="var(--color-error)" strokeWidth={2} />
          {trendData.map((d, i) => (
            <text key={d.month} x={padding + i * step} y={height - padding + 16} textAnchor="middle" className="fill-on-surface-variant" fontSize={10} fontFamily="var(--font-label)">
              {d.month}
            </text>
          ))}
        </svg>
        <div className="flex gap-4 mt-3">
          <span className="flex items-center gap-1 font-label text-[length:var(--text-label-sm)] text-primary">
            <span className="w-3 h-0.5 bg-primary inline-block" /> Evaluations
          </span>
          <span className="flex items-center gap-1 font-label text-[length:var(--text-label-sm)] text-error">
            <span className="w-3 h-0.5 bg-error inline-block" /> Violations
          </span>
        </div>
      </div>
    </div>
  );
}
