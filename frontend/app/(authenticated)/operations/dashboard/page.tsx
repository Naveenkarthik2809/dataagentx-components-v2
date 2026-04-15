"use client";

import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { MetricCard } from "@/components/ui/metric-card";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { Icon } from "@/components/ui/icon";
import { healthStatuses, alerts } from "@/lib/mock/generators";

const healthMap: Record<string, StatusType> = {
  healthy: "healthy",
  degraded: "syncing",
  down: "failed",
};

const uptime = 99.94;
const errorRate = 0.12;
const throughput = 12_450;

export default function OperationsDashboardPage() {
  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-8">
        Operations Dashboard
      </h1>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <MetricCard label="Uptime" value={`${uptime}%`} trend="up" trendValue="+0.02%" sparklineData={[99.8, 99.85, 99.9, 99.92, uptime]} />
        <MetricCard label="Error Rate" value={`${errorRate}%`} trend="down" trendValue="-0.05%" sparklineData={[0.25, 0.2, 0.18, 0.15, errorRate]} />
        <MetricCard label="Throughput" value={`${throughput.toLocaleString()} req/s`} trend="up" trendValue="+8%" sparklineData={[10000, 11000, 11500, 12000, throughput]} />
        <MetricCard label="Open Alerts" value={alerts.filter((a) => a.status === "open").length} trend="down" trendValue="-3" />
      </div>

      <h2 className="border-l-4 border-primary pl-3 py-2 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
        Service Health
      </h2>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {healthStatuses.slice(0, 12).map((svc) => (
          <div key={svc.id} className="bg-surface-container-lowest shadow-brutalist p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <StatusBadge status={healthMap[svc.status] ?? "pending"} label={svc.status} />
              <span className="font-headline text-[length:var(--text-title-sm)] text-on-surface">{svc.service}</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                {svc.uptime}%
              </span>
              <span className="font-mono text-[length:var(--text-label-sm)] text-on-surface-variant">
                {svc.responseTimeMs}ms
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
