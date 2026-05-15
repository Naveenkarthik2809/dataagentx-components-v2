"use client";

import { useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { MetricCard } from "@/components/ui/metric-card";
import { useOperationsStore } from "@/stores/operations-store";

type SeverityFilter = "all" | "critical" | "warning" | "info";
type StatusFilter = "all" | "open" | "acknowledged" | "resolved";

export default function OperationsDashboardPage() {
  const alerts = useOperationsStore((s) => s.data);
  const fetchAlerts = useOperationsStore((s) => s.fetch);

  useEffect(() => {
    fetchAlerts();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const filtered = useMemo(() => {
    let result = [...alerts];
    if (severityFilter !== "all") result = result.filter((a) => a.severity === severityFilter);
    if (statusFilter !== "all") result = result.filter((a) => a.status === statusFilter);
    return result;
  }, [alerts, severityFilter, statusFilter]);

  const criticalCount = useMemo(() => alerts.filter((a) => a.severity === "critical" && a.status !== "resolved").length, [alerts]);
  const openCount = useMemo(() => alerts.filter((a) => a.status === "open").length, [alerts]);
  const resolvedCount = useMemo(() => alerts.filter((a) => a.status === "resolved").length, [alerts]);
  const acknowledgedCount = useMemo(() => alerts.filter((a) => a.status === "acknowledged").length, [alerts]);

  const severityIcon = (severity: string) => {
    switch (severity) {
      case "critical": return "error";
      case "warning": return "warning";
      default: return "info";
    }
  };

  const severityColor = (severity: string) => {
    switch (severity) {
      case "critical": return "text-error";
      case "warning": return "text-warning";
      default: return "text-primary";
    }
  };

  const statusColor = (status: string) => {
    switch (status) {
      case "open": return "bg-error/10 text-error";
      case "acknowledged": return "bg-warning/10 text-warning";
      case "resolved": return "bg-tertiary/10 text-tertiary";
      default: return "bg-surface-container-low text-on-surface-variant";
    }
  };

  return (
    <div className="p-[var(--content-padding)]">
      {/* Summary metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <MetricCard label="Critical Alerts" value={criticalCount} trend="down" trendValue="-2" />
        <MetricCard label="Open" value={openCount} trend="up" trendValue={`${openCount}`} />
        <MetricCard label="Acknowledged" value={acknowledgedCount} trend="neutral" />
        <MetricCard label="Resolved" value={resolvedCount} trend="up" trendValue={`+${resolvedCount}`} />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-4 mb-8">
        <div className="flex gap-2">
          {(["all", "critical", "warning", "info"] as SeverityFilter[]).map((sev) => (
            <button
              key={sev}
              type="button"
              onClick={() => setSeverityFilter(sev)}
              className={`px-4 py-2 border-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
                severityFilter === sev
                  ? "border-primary bg-surface-container-low text-primary"
                  : "border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:border-outline"
              }`}
            >
              {sev}
            </button>
          ))}
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
          className="bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
        >
          <option value="all">All Statuses</option>
          <option value="open">Open</option>
          <option value="acknowledged">Acknowledged</option>
          <option value="resolved">Resolved</option>
        </select>
      </div>

      {/* Alerts list */}
      <div className="bg-surface-container-lowest shadow-brutalist p-5">
        <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
          Alerts ({filtered.length})
        </h2>
        <div className="space-y-3">
          {filtered.slice(0, 20).map((alert) => (
            <div
              key={alert.id}
              className="flex items-start gap-3 p-4 border border-outline-variant/50 bg-surface-container-lowest hover:bg-surface-container-low transition-colors"
            >
              <Icon name={severityIcon(alert.severity)} size={20} className={severityColor(alert.severity)} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <h3 className="font-body text-[length:var(--text-body-md)] text-on-surface font-medium truncate">
                    {alert.title}
                  </h3>
                  <span className={`inline-block px-2 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest ${statusColor(alert.status)}`}>
                    {alert.status}
                  </span>
                </div>
                <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant truncate">
                  {alert.message}
                </p>
                <div className="flex items-center gap-4 mt-2">
                  <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                    {alert.source}
                  </span>
                  <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                    {new Date(alert.createdAt).toLocaleDateString()}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
