"use client";

import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { Icon } from "@/components/ui/icon";
import { pipelineGraphNodes } from "@/lib/mock/generators";
import { mockId } from "@/lib/mock/generators/helpers";

interface ValidationIssue {
  id: string;
  nodeId: string;
  nodeLabel: string;
  severity: "error" | "warning";
  message: string;
}

const validationIssues: ValidationIssue[] = [
  { id: mockId("val"), nodeId: "n1", nodeLabel: "PostgreSQL Source", severity: "error", message: "Connection timeout exceeds 30s limit" },
  { id: mockId("val"), nodeId: "n1", nodeLabel: "PostgreSQL Source", severity: "warning", message: "No retry policy configured" },
  { id: mockId("val"), nodeId: "n3", nodeLabel: "Normalize Fields", severity: "error", message: "Output schema mismatch: field 'amount' type conflict (string vs float)" },
  { id: mockId("val"), nodeId: "n3", nodeLabel: "Normalize Fields", severity: "warning", message: "Null handling not specified for 3 fields" },
  { id: mockId("val"), nodeId: "n4", nodeLabel: "Join Enrichment", severity: "warning", message: "Join key 'user_id' may produce duplicates" },
  { id: mockId("val"), nodeId: "n5", nodeLabel: "Snowflake Sink", severity: "error", message: "Destination table 'staging.users' does not exist" },
  { id: mockId("val"), nodeId: "n5", nodeLabel: "Snowflake Sink", severity: "warning", message: "Write mode 'append' may cause duplicates without dedup step" },
];

const errorCount = validationIssues.filter((i) => i.severity === "error").length;
const warningCount = validationIssues.filter((i) => i.severity === "warning").length;

export default function ValidationPage() {
  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">
        Pipeline Validation
      </h1>

      {/* Summary */}
      <div className="flex gap-4 mb-6">
        <div className="flex items-center gap-2 bg-surface-container-lowest shadow-brutalist px-4 py-3">
          <Icon name="error" filled size={20} className="text-error" />
          <span className="font-headline text-[length:var(--text-title-md)] text-error">{errorCount}</span>
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Errors</span>
        </div>
        <div className="flex items-center gap-2 bg-surface-container-lowest shadow-brutalist px-4 py-3">
          <Icon name="warning" filled size={20} className="text-on-surface-variant" />
          <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">{warningCount}</span>
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Warnings</span>
        </div>
      </div>

      {/* Issues grouped by node */}
      <div className="space-y-4">
        {pipelineGraphNodes.map((node) => {
          const nodeIssues = validationIssues.filter((i) => i.nodeId === node.id);
          if (nodeIssues.length === 0) return null;
          return (
            <div key={node.id} className="bg-surface-container-lowest shadow-brutalist p-5">
              <div className="flex items-center gap-2 mb-3">
                <Icon name="account_tree" size={18} className="text-primary" />
                <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">{node.label}</span>
                <span className="px-2 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                  {node.type}
                </span>
              </div>
              <div className="space-y-2">
                {nodeIssues.map((issue) => (
                  <div
                    key={issue.id}
                    className={`flex items-start gap-2 p-3 ${
                      issue.severity === "error" ? "bg-error/10 border-l-4 border-error" : "bg-surface-container-low border-l-4 border-outline-variant"
                    }`}
                  >
                    <Icon
                      name={issue.severity === "error" ? "error" : "warning"}
                      filled
                      size={18}
                      className={issue.severity === "error" ? "text-error" : "text-on-surface-variant"}
                    />
                    <span className="font-body text-[length:var(--text-body-md)] text-on-surface">{issue.message}</span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
