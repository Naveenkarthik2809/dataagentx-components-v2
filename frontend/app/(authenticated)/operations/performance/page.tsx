"use client";

import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { MetricCard } from "@/components/ui/metric-card";

const latencyData = [
  { label: "Mon", p50: 45, p95: 120, p99: 280 },
  { label: "Tue", p50: 42, p95: 115, p99: 260 },
  { label: "Wed", p50: 48, p95: 130, p99: 310 },
  { label: "Thu", p50: 40, p95: 110, p99: 245 },
  { label: "Fri", p50: 44, p95: 125, p99: 275 },
  { label: "Sat", p50: 35, p95: 90, p99: 200 },
  { label: "Sun", p50: 32, p95: 85, p99: 190 },
];

const throughputData = [
  { label: "Mon", value: 12400 },
  { label: "Tue", value: 13100 },
  { label: "Wed", value: 11800 },
  { label: "Thu", value: 14200 },
  { label: "Fri", value: 13500 },
  { label: "Sat", value: 8900 },
  { label: "Sun", value: 7600 },
];

const errorRateData = [
  { label: "Mon", value: 0.15 },
  { label: "Tue", value: 0.12 },
  { label: "Wed", value: 0.22 },
  { label: "Thu", value: 0.08 },
  { label: "Fri", value: 0.14 },
  { label: "Sat", value: 0.06 },
  { label: "Sun", value: 0.05 },
];

function SimpleLineChart({ data, color, label, unit }: { data: { label: string; value: number }[]; color: string; label: string; unit: string }) {
  const maxVal = Math.max(...data.map((d) => d.value));
  const width = 500;
  const height = 200;
  const padding = 40;
  const step = (width - padding * 2) / (data.length - 1);

  const points = data
    .map((d, i) => `${padding + i * step},${height - padding - (d.value / maxVal) * (height - padding * 2)}`)
    .join(" ");

  return (
    <div className="bg-surface-container-lowest shadow-brutalist p-5">
      <h3 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
        {label}
      </h3>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
        <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} stroke="var(--color-outline-variant)" strokeWidth={1} />
        <line x1={padding} y1={padding} x2={padding} y2={height - padding} stroke="var(--color-outline-variant)" strokeWidth={1} />
        <polyline points={points} fill="none" stroke={color} strokeWidth={2} />
        {data.map((d, i) => (
          <text key={d.label} x={padding + i * step} y={height - padding + 16} textAnchor="middle" className="fill-on-surface-variant" fontSize={10} fontFamily="var(--font-label)">
            {d.label}
          </text>
        ))}
      </svg>
    </div>
  );
}

export default function PerformancePage() {
  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-8">
        Performance
      </h1>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <MetricCard label="P50 Latency" value="42ms" trend="down" trendValue="-3ms" sparklineData={latencyData.map((d) => d.p50)} />
        <MetricCard label="P95 Latency" value="115ms" trend="down" trendValue="-10ms" sparklineData={latencyData.map((d) => d.p95)} />
        <MetricCard label="Throughput" value="12.4K req/s" trend="up" trendValue="+5%" sparklineData={throughputData.map((d) => d.value)} />
        <MetricCard label="Error Rate" value="0.12%" trend="down" trendValue="-0.03%" sparklineData={errorRateData.map((d) => d.value)} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SimpleLineChart data={throughputData} color="var(--color-primary)" label="Throughput" unit="req/s" />
        <SimpleLineChart data={errorRateData} color="var(--color-error)" label="Error Rate" unit="%" />
      </div>
    </div>
  );
}
