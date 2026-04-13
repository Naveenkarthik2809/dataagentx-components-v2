"use client";

import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { Icon } from "@/components/ui/icon";
import { MetricCard } from "@/components/ui/metric-card";
import { mockId, daysAgo } from "@/lib/mock/generators/helpers";

interface Insight {
  id: string;
  type: "anomaly" | "trend" | "recommendation";
  title: string;
  description: string;
  severity: "high" | "medium" | "low";
  detectedAt: string;
}

const insightIcons: Record<string, string> = {
  anomaly: "warning",
  trend: "trending_up",
  recommendation: "lightbulb",
};

const severityColors: Record<string, string> = {
  high: "text-error",
  medium: "text-primary",
  low: "text-on-surface-variant",
};

const insights: Insight[] = [
  { id: mockId("ins"), type: "anomaly", title: "Spike in ingestion errors", description: "Error rate increased 340% in the last 2 hours for the Salesforce connector. Investigate connection stability.", severity: "high", detectedAt: daysAgo(0) },
  { id: mockId("ins"), type: "trend", title: "Pipeline duration trending up", description: "Average pipeline duration has increased 18% over the past 7 days. Consider optimizing transformation steps.", severity: "medium", detectedAt: daysAgo(1) },
  { id: mockId("ins"), type: "recommendation", title: "Underutilized data source", description: "The 'Legacy_CRM' source has not been queried in 30 days. Consider archiving or removing it.", severity: "low", detectedAt: daysAgo(2) },
  { id: mockId("ins"), type: "anomaly", title: "Unusual query pattern detected", description: "A 5x increase in SELECT queries on the orders table was detected outside business hours.", severity: "high", detectedAt: daysAgo(0) },
  { id: mockId("ins"), type: "trend", title: "Storage growth accelerating", description: "Storage consumption is growing 25% faster than projected. Current trajectory will exceed quota in 45 days.", severity: "medium", detectedAt: daysAgo(3) },
  { id: mockId("ins"), type: "recommendation", title: "Enable caching for frequent queries", description: "Top 10 queries account for 60% of compute. Enabling result caching could reduce costs by ~$200/mo.", severity: "low", detectedAt: daysAgo(4) },
  { id: mockId("ins"), type: "anomaly", title: "Schema drift in products table", description: "3 new columns detected in the upstream products schema that are not mapped in the current pipeline.", severity: "medium", detectedAt: daysAgo(1) },
  { id: mockId("ins"), type: "trend", title: "Data quality scores improving", description: "Overall data quality score has improved from 87% to 94% over the past 30 days.", severity: "low", detectedAt: daysAgo(5) },
];

export default function InsightsPage() {
  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-8">
        AI Insights
      </h1>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <MetricCard label="Total Insights" value={insights.length} trend="up" trendValue="+3" />
        <MetricCard label="Anomalies" value={insights.filter((i) => i.type === "anomaly").length} trend="up" trendValue="+1" />
        <MetricCard label="Trends" value={insights.filter((i) => i.type === "trend").length} trend="neutral" />
        <MetricCard label="Recommendations" value={insights.filter((i) => i.type === "recommendation").length} trend="neutral" />
      </div>

      <h2 className="border-l-4 border-primary pl-3 py-2 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
        Recent Insights
      </h2>

      <div className="space-y-3">
        {insights.map((insight) => (
          <div key={insight.id} className="bg-surface-container-lowest shadow-brutalist p-5 flex gap-4">
            <div className={`flex-shrink-0 ${severityColors[insight.severity]}`}>
              <Icon name={insightIcons[insight.type]} size={24} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <h3 className="font-headline text-[length:var(--text-title-sm)] text-on-surface">
                  {insight.title}
                </h3>
                <span className={`px-2 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest ${
                  insight.severity === "high" ? "bg-error-container text-on-error-container" :
                  insight.severity === "medium" ? "bg-surface-container-high text-primary" :
                  "bg-surface-container-high text-on-surface-variant"
                }`}>
                  {insight.severity}
                </span>
                <span className="px-2 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                  {insight.type}
                </span>
              </div>
              <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant mb-2">
                {insight.description}
              </p>
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                Detected {new Date(insight.detectedAt).toLocaleDateString()}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
