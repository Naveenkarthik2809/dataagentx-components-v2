"use client";

import type { DomainModel } from "@/lib/mock/generators";
import { StatsCard } from "./stats-card";
import { VersionHistorySidebar } from "./version-history-sidebar";

interface OverviewTabProps {
  model: DomainModel;
}

export function OverviewTab({ model }: OverviewTabProps) {
  return (
    <div className="flex gap-6">
      <div className="flex-1">
        <div className="grid grid-cols-2 gap-4">
          <StatsCard
            label="Total Entities"
            value={model.entities.length}
            delta="+24 this week"
            deltaColor="text-primary"
            icon="layers"
          />
          <StatsCard
            label="Active Events"
            value={model.events.length}
            delta="Streaming"
            deltaColor="text-on-surface-variant"
            icon="bolt"
          />
          <StatsCard
            label="Semantic Models"
            value={model.semanticModels.length}
            delta="100% Mapped"
            deltaColor="text-tertiary"
            icon="hub"
          />
          <StatsCard
            label="Conformance Rules"
            value={model.rules.length}
            delta="3 Failing"
            deltaColor="text-error"
            icon="rule"
          />
        </div>
      </div>
      <div className="w-80 shrink-0">
        <VersionHistorySidebar entries={model.versionHistory} />
      </div>
    </div>
  );
}
