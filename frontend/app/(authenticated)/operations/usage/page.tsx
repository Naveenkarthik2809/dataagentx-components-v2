"use client";

import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { MetricCard } from "@/components/ui/metric-card";

const usageCategories = [
  {
    name: "Compute",
    current: "78%",
    trend: "up" as const,
    trendValue: "+5%",
    sparkline: [60, 65, 70, 72, 75, 78],
    data: [
      { label: "Mon", value: 72 },
      { label: "Tue", value: 75 },
      { label: "Wed", value: 78 },
      { label: "Thu", value: 74 },
      { label: "Fri", value: 76 },
      { label: "Sat", value: 65 },
      { label: "Sun", value: 60 },
    ],
    color: "var(--color-primary)",
  },
  {
    name: "Storage",
    current: "2.4 TB",
    trend: "up" as const,
    trendValue: "+12%",
    sparkline: [1.8, 1.9, 2.0, 2.1, 2.2, 2.4],
    data: [
      { label: "Jan", value: 1.8 },
      { label: "Feb", value: 1.9 },
      { label: "Mar", value: 2.0 },
      { label: "Apr", value: 2.1 },
      { label: "May", value: 2.2 },
      { label: "Jun", value: 2.4 },
    ],
    color: "var(--color-secondary)",
  },
  {
    name: "API Calls",
    current: "1.2M",
    trend: "up" as const,
    trendValue: "+8%",
    sparkline: [900000, 950000, 1000000, 1050000, 1100000, 1200000],
    data: [
      { label: "Mon", value: 180000 },
      { label: "Tue", value: 195000 },
      { label: "Wed", value: 210000 },
      { label: "Thu", value: 200000 },
      { label: "Fri", value: 190000 },
      { label: "Sat", value: 120000 },
      { label: "Sun", value: 105000 },
    ],
    color: "var(--color-tertiary)",
  },
  {
    name: "Token Usage",
    current: "4.8M",
    trend: "up" as const,
    trendValue: "+15%",
    sparkline: [3200000, 3600000, 3900000, 4200000, 4500000, 4800000],
    data: [
      { label: "Mon", value: 720000 },
      { label: "Tue", value: 780000 },
      { label: "Wed", value: 810000 },
      { label: "Thu", value: 750000 },
      { label: "Fri", value: 690000 },
      { label: "Sat", value: 520000 },
      { label: "Sun", value: 480000 },
    ],
    color: "var(--color-error)",
  },
];

function UsageChart({ data, color, label }: { data: { label: string; value: number }[]; color: string; label: string }) {
  const maxVal = Math.max(...data.map((d) => d.value));
  const width = 400;
  const height = 180;
  const padding = 36;
  const barWidth = (width - padding * 2) / data.length - 4;

  return (
    <div className="bg-surface-container-lowest shadow-brutalist p-5">
      <h3 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
        {label}
      </h3>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
        <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} stroke="var(--color-outline-variant)" strokeWidth={1} />
        {data.map((d, i) => {
          const barH = (d.value / maxVal) * (height - padding * 2);
          const x = padding + i * ((width - padding * 2) / data.length) + 2;
          return (
            <g key={d.label}>
              <rect x={x} y={height - padding - barH} width={barWidth} height={barH} fill={color} opacity={0.8} />
              <text x={x + barWidth / 2} y={height - padding + 14} textAnchor="middle" className="fill-on-surface-variant" fontSize={9} fontFamily="var(--font-label)">
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function UsagePage() {
  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-8">
        Usage &amp; Consumption
      </h1>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {usageCategories.map((cat) => (
          <MetricCard key={cat.name} label={cat.name} value={cat.current} trend={cat.trend} trendValue={cat.trendValue} sparklineData={cat.sparkline} />
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {usageCategories.map((cat) => (
          <UsageChart key={cat.name} data={cat.data} color={cat.color} label={cat.name} />
        ))}
      </div>
    </div>
  );
}
