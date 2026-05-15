"use client";

import { IntegrationsSection } from "@/components/workspace-services/integrations-section";

export function IntegrationsPage() {
  return (
    <div className="p-[var(--content-padding)]">
      {/* Header */}
      <div className="mb-10">
        <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface tracking-tight leading-none mb-4">
          Integrations
        </h1>
        <p className="text-lg text-on-surface-variant font-body border-l-4 border-primary pl-4">
          Connect your workspace to external services. Configure GitHub for version control
          and Snowflake for data warehouse access.
        </p>
      </div>

      <IntegrationsSection />
    </div>
  );
}
