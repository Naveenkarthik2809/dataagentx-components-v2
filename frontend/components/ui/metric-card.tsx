"use client";

import { Icon } from "@/components/ui/icon";

export interface MetricCardProps {
  label: string;
  value: string | number;
  trend?: "up" | "down" | "neutral";
  trendValue?: string;
  sparklineData?: number[];
  className?: string;
}

export function MetricCard({
  label,
  value,
  trend,
  trendValue,
  sparklineData,
  className = "",
}: MetricCardProps) {
  return (
    <div
      className={`bg-surface-container-lowest border border-transparent rounded-lg shadow-card hover:shadow-lg transition-all p-3 flex flex-col gap-2 ${className}`}
    >
      <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
        {label}
      </span>

      <div className="flex items-end justify-between gap-3">
        <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">
          {value}
        </span>

        {trend && (
          <TrendIndicator trend={trend} value={trendValue} />
        )}
      </div>

      {sparklineData && sparklineData.length > 1 && (
        <Sparkline data={sparklineData} />
      )}
    </div>
  );
}

function TrendIndicator({
  trend,
  value,
}: {
  trend: "up" | "down" | "neutral";
  value?: string;
}) {
  const config = {
    up: { icon: "trending_up", color: "text-tertiary" },
    down: { icon: "trending_down", color: "text-error" },
    neutral: { icon: "trending_flat", color: "text-on-surface-variant" },
  }[trend];

  return (
    <span className={`inline-flex items-center gap-1 font-label text-[length:var(--text-label-sm)] ${config.color}`}>
      <Icon name={config.icon} size={16} />
      {value && <span>{value}</span>}
    </span>
  );
}

function Sparkline({ data }: { data: number[] }) {
  const max = Math.max(...data);
  const min = Math.min(...data);
  const range = max - min || 1;
  const height = 32;
  const width = 80;
  const step = width / (data.length - 1);

  const points = data
    .map((v, i) => `${i * step},${height - ((v - min) / range) * height}`)
    .join(" ");

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="text-primary"
      aria-hidden="true"
    >
      <polyline
        points={points}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    </svg>
  );
}
