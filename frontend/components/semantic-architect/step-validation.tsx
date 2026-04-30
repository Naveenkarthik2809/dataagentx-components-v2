"use client";

import { useMemo, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { TopologyCanvas } from "@/components/semantic-architect/topology-canvas";
import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";

export function StepValidation() {
  const tables = useSemanticArchitectStore((s) => s.tables);
  const mappedEntities = useSemanticArchitectStore((s) => s.mappedEntities);
  const relationships = useSemanticArchitectStore((s) => s.relationships);
  const rules = useSemanticArchitectStore((s) => s.rules);
  const metrics = useSemanticArchitectStore((s) => s.metrics);
  const rlsRules = useSemanticArchitectStore((s) => s.rlsRules);
  const getStepValidation = useSemanticArchitectStore((s) => s.getStepValidation);

  const [topoExpanded, setTopoExpanded] = useState(false);

  const selectedTables = useMemo(() => tables.filter((t) => t.selected), [tables]);
  const { valid, pending } = getStepValidation();
  const warningCount = rules.filter((r) => r.status === "failing").length;

  const totalEntities = mappedEntities.length;
  const totalRelationships = relationships.length;
  const computedMetrics = metrics.length;
  const totalColumns = selectedTables.reduce((sum, t) => sum + t.columns.length, 0);

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-auto">
      <div className="p-4">
        {/* Main grid: Canvas left, Stats right */}
        <div className="mt-4 flex items-stretch gap-4">
          {/* ER Topology Canvas — focal point */}
          <div className="min-w-0 flex-1">
            <TopologyCanvas
              expanded={topoExpanded}
              onToggleExpand={() => setTopoExpanded((v) => !v)}
            />
          </div>

          {/* Right sidebar — hidden when canvas expanded */}
          {!topoExpanded && (
            <div className="w-64 shrink-0 space-y-4">
              {/* Validation Status */}
              <div className="border border-outline-variant bg-surface-container-lowest p-4 shadow-brutalist">
                <div className="flex items-center gap-2">
                  <span className={`h-3 w-3 rounded-sm ${valid ? "bg-green-600" : "bg-error"}`} />
                  <h3 className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface">
                    Validation Status
                  </h3>
                </div>
                <p className={`mt-2 font-headline text-[length:var(--text-headline-sm)] ${valid ? "text-green-600" : "text-error"}`}>
                  {valid ? "Passed" : "Failed"}
                </p>
                <p className="mt-1 text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                  {pending.length} errors · {warningCount} warnings
                </p>
                {!valid && (
                  <ul className="mt-3 space-y-1">
                    {pending.map((msg) => (
                      <li key={msg} className="flex items-start gap-1 text-[length:var(--text-body-sm)] text-error">
                        <Icon name="error" size={14} className="mt-0.5 shrink-0" />
                        {msg}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Model Statistics */}
              <div className="border border-outline-variant bg-surface-container-lowest p-4 shadow-brutalist">
                <h3 className="mb-3 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface">
                  Model Statistics
                </h3>
                <div className="space-y-2">
                  {[
                    { label: "Total Entities", value: totalEntities },
                    { label: "Relationships", value: totalRelationships },
                    { label: "Computed Metrics", value: computedMetrics },
                    { label: "Total Columns", value: totalColumns },
                    { label: "Security Rules", value: rlsRules.length },
                    { label: "Validation Rules", value: rules.length },
                  ].map(({ label, value }) => (
                    <div key={label} className="flex items-center justify-between border-b border-outline-variant pb-1.5 last:border-b-0 last:pb-0">
                      <span className="text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">{label}</span>
                      <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">{value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
