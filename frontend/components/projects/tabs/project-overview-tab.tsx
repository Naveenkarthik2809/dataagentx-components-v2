"use client";

import { MetricCard } from "@/components/ui/metric-card";
import { Icon } from "@/components/ui/icon";
import type { Project } from "@/lib/mock/generators";

interface ProjectOverviewTabProps {
  project: Project;
}

const recentActivity = [
  { id: "1", icon: "hub", text: "Pipeline 'Customer ETL' completed successfully", time: "2 hours ago" },
  { id: "2", icon: "smart_toy", text: "Agent 'Data Quality Checker' ran 12 validations", time: "4 hours ago" },
  { id: "3", icon: "account_tree", text: "Semantic model 'Core Patient Schema' updated to V2.4.1", time: "1 day ago" },
  { id: "4", icon: "database", text: "Data source 'Healthcare_DB' synced 50k records", time: "1 day ago" },
  { id: "5", icon: "edit", text: "Project settings updated by Clinical Data Team", time: "3 days ago" },
];

export function ProjectOverviewTab({ project }: ProjectOverviewTabProps) {
  return (
    <div className="flex flex-col gap-6">
      {/* Metric cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard label="Pipelines" value={project.resources.pipelines} />
        <MetricCard label="Agents" value={project.resources.agents} />
        <MetricCard label="Semantic Models" value={project.resources.semanticModels} />
        <MetricCard label="Data Sources" value={project.resources.dataSources} />
      </div>

      {/* Recent Activity */}
      <div>
        <h2 className="font-headline text-[length:var(--text-title-md)] text-on-surface mb-4">
          Recent Activity
        </h2>
        <div className="bg-surface-container-lowest rounded-lg shadow-card p-5 flex flex-col gap-0">
          {recentActivity.map((item) => (
            <div
              key={item.id}
              className="flex items-start gap-3 py-3 border-b border-outline-variant/30 last:border-b-0"
            >
              <Icon name={item.icon} size={18} className="text-on-surface-variant mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="font-body text-[length:var(--text-body-sm)] text-on-surface">
                  {item.text}
                </p>
                <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                  {item.time}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
