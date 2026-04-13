"use client";

import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { MetricCard } from "@/components/ui/metric-card";
import { Icon } from "@/components/ui/icon";
import { mockId } from "@/lib/mock/generators/helpers";

const classificationTags = ["PII", "Financial", "Public", "Internal", "Confidential", "Restricted"];
const owners = ["alice@dataagentx.io", "bob@dataagentx.io", "carol@dataagentx.io"];

interface GovernanceItem {
  id: string;
  resource: string;
  classification: string;
  owner: string;
  complianceScore: number;
}

const governanceItems: GovernanceItem[] = [
  "Users Table", "Orders Table", "Products Table", "Transactions Table",
  "Sessions Table", "Events Table", "Payments Table", "Invoices Table",
  "Customers Table", "Employees Table", "Audit Logs", "API Keys",
].map((resource, i) => ({
  id: mockId("gov"),
  resource,
  classification: classificationTags[i % classificationTags.length],
  owner: owners[i % owners.length],
  complianceScore: 70 + (i % 30),
}));

const avgScore = Math.round(governanceItems.reduce((s, g) => s + g.complianceScore, 0) / governanceItems.length);

const classificationColors: Record<string, string> = {
  PII: "bg-error-container text-on-error-container",
  Financial: "bg-primary text-on-primary",
  Confidential: "bg-secondary text-on-primary",
  Restricted: "bg-error text-on-primary",
  Internal: "bg-surface-container-high text-on-surface-variant",
  Public: "bg-tertiary text-on-primary",
};

export default function GovernancePage() {
  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-8">
        Governance
      </h1>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <MetricCard label="Avg Compliance Score" value={`${avgScore}%`} trend="up" trendValue="+3%" />
        <MetricCard label="Classified Resources" value={governanceItems.length} trend="neutral" />
        <MetricCard label="PII Resources" value={governanceItems.filter((g) => g.classification === "PII").length} trend="neutral" />
        <MetricCard label="Below Threshold" value={governanceItems.filter((g) => g.complianceScore < 80).length} trend="down" trendValue="-2" />
      </div>

      <h2 className="border-l-4 border-primary pl-3 py-2 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
        Data Classification &amp; Ownership
      </h2>

      <div className="space-y-2">
        {governanceItems.map((item) => (
          <div key={item.id} className="bg-surface-container-lowest shadow-brutalist p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Icon name="database" size={20} className="text-on-surface-variant" />
              <span className="font-headline text-[length:var(--text-title-sm)] text-on-surface">{item.resource}</span>
              <span className={`px-2 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest ${classificationColors[item.classification] ?? "bg-surface-container-high text-on-surface-variant"}`}>
                {item.classification}
              </span>
            </div>
            <div className="flex items-center gap-4">
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                {item.owner.split("@")[0]}
              </span>
              <div className="flex items-center gap-2">
                <div className="w-24 h-2 bg-surface-container-high">
                  <div
                    className={`h-full ${item.complianceScore >= 90 ? "bg-tertiary" : item.complianceScore >= 80 ? "bg-primary" : "bg-error"}`}
                    style={{ width: `${item.complianceScore}%` }}
                  />
                </div>
                <span className="font-mono text-[length:var(--text-label-sm)] text-on-surface w-10 text-right">
                  {item.complianceScore}%
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
