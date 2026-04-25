"use client";

import { useMemo, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { TopologyCanvas } from "@/components/semantic-architect/topology-canvas";
import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";

/** Generate mock synthesized preview rows from selected tables */
function generateSynthesizedRows(
  tables: ReturnType<typeof useSemanticArchitectStore.getState>["tables"],
  limit: number,
) {
  const selected = tables.filter((t) => t.selected);
  if (selected.length === 0) return { columns: [] as string[], rows: [] as Record<string, string | number>[] };

  const base = selected[0];
  const columns = base.columns.map((c) => c.name);
  const rows: Record<string, string | number>[] = [];
  for (let i = 0; i < limit; i++) {
    const row: Record<string, string | number> = {};
    base.columns.forEach((col) => {
      if (col.type.startsWith("INT")) {
        row[col.name] = Math.floor(Math.random() * 90000) + 10000;
      } else if (col.type.startsWith("DECIMAL")) {
        row[col.name] = (Math.random() * 50000).toFixed(2);
      } else if (col.type.includes("DATE") || col.type.includes("TIMESTAMP")) {
        const y = 2023 + Math.floor(Math.random() * 2);
        const m = String(Math.floor(Math.random() * 12) + 1).padStart(2, "0");
        const d = String(Math.floor(Math.random() * 28) + 1).padStart(2, "0");
        row[col.name] = `${y}-${m}-${d}`;
      } else {
        row[col.name] = `${col.name}_${String(i + 1).padStart(3, "0")}`;
      }
    });
    rows.push(row);
  }
  return { columns, rows };
}

export function StepValidation() {
  const tables = useSemanticArchitectStore((s) => s.tables);
  const mappedEntities = useSemanticArchitectStore((s) => s.mappedEntities);
  const relationships = useSemanticArchitectStore((s) => s.relationships);
  const rules = useSemanticArchitectStore((s) => s.rules);
  const metrics = useSemanticArchitectStore((s) => s.metrics);
  const rlsRules = useSemanticArchitectStore((s) => s.rlsRules);
  const getStepValidation = useSemanticArchitectStore((s) => s.getStepValidation);

  const [previewLimit, setPreviewLimit] = useState(10);
  const [previewQuery, setPreviewQuery] = useState("");
  const [topoExpanded, setTopoExpanded] = useState(false);

  const selectedTables = useMemo(() => tables.filter((t) => t.selected), [tables]);
  const { valid, pending } = getStepValidation();
  const warningCount = rules.filter((r) => r.status === "failing").length;

  const totalEntities = mappedEntities.length;
  const totalRelationships = relationships.length;
  const computedMetrics = metrics.length;
  const totalColumns = selectedTables.reduce((sum, t) => sum + t.columns.length, 0);

  const { columns: previewColumns, rows: previewRows } = useMemo(
    () => generateSynthesizedRows(tables, previewLimit),
    [tables, previewLimit],
  );

  const filteredRows = previewQuery
    ? previewRows.filter((row) =>
        Object.values(row).some((v) =>
          String(v).toLowerCase().includes(previewQuery.toLowerCase()),
        ),
      )
    : previewRows;

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-auto">
      <div className="p-6">
        {/* Header */}
        <h1 className="font-headline text-[length:var(--text-headline-lg)] font-bold text-on-surface">
          Model Blueprint Preview
        </h1>
        <div className="mt-2 border-l-4 border-primary pl-4">
          <p className="text-[length:var(--text-body-md)] text-on-surface-variant">
            Final validation stage. Review the entity-relationship topology and verify the
            synthesized data preview before executing the physical deployment script to
            the target data warehouse.
          </p>
        </div>

        {/* Main grid: Canvas left, Stats right — both stretch to same height */}
        <div className="mt-8 flex items-stretch gap-6">
          {/* ER Topology Canvas */}
          <div className={`min-w-0 flex-1`}>
            <TopologyCanvas
              expanded={topoExpanded}
              onToggleExpand={() => setTopoExpanded((v) => !v)}
            />
          </div>

          {/* Right sidebar — Validation Status + Model Statistics (hidden when expanded) */}
          {!topoExpanded && (
          <div className="w-72 shrink-0 space-y-6">
            {/* Validation Status */}
            <div className="border border-outline-variant bg-surface-container-lowest p-4 shadow-brutalist">
              <div className="flex items-center gap-2">
                <span className={`h-3 w-3 rounded-sm ${valid ? "bg-green-600" : "bg-error"}`} />
                <h3 className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-on-surface">
                  Validation Status
                </h3>
              </div>
              <p className={`mt-2 font-headline text-[length:var(--text-headline-md)] ${valid ? "text-green-600" : "text-error"}`}>
                {valid ? "Passed" : "Failed"}
              </p>
              <p className="mt-1 text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                {pending.length} errors, {warningCount} warnings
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
              <h3 className="mb-4 font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-on-surface">
                Model Statistics
              </h3>
              <div className="space-y-3">
                {[
                  { label: "Total Entities", value: totalEntities },
                  { label: "Relationships", value: totalRelationships },
                  { label: "Computed Metrics", value: computedMetrics },
                  { label: "Total Columns", value: totalColumns },
                  { label: "Security Rules", value: rlsRules.length },
                  { label: "Validation Rules", value: rules.length },
                ].map(({ label, value }) => (
                  <div key={label} className="flex items-center justify-between border-b border-outline-variant pb-2 last:border-b-0 last:pb-0">
                    <span className="text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">{label}</span>
                    <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">{value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          )}
        </div>

        {/* Synthesized Data Preview */}
        <div className="mt-8">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <h2 className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-on-surface">
              Synthesized Data Preview
            </h2>
            <span className="bg-surface-container-high px-3 py-1 font-label text-[length:var(--text-label-sm)] text-on-surface">
              Limit: {previewLimit} rows
            </span>
            <select
              value={previewLimit}
              onChange={(e) => setPreviewLimit(Number(e.target.value))}
              className="border border-outline-variant bg-surface-container-lowest px-2 py-1 text-[length:var(--text-body-sm)] text-on-surface focus:outline-none"
            >
              <option value={5}>5 rows</option>
              <option value={10}>10 rows</option>
              <option value={25}>25 rows</option>
              <option value={50}>50 rows</option>
            </select>
            <div className="flex flex-1 items-center gap-2 border border-outline-variant bg-surface-container-lowest px-3 py-1">
              <Icon name="search" size={16} className="text-on-surface-variant" />
              <input
                type="text"
                placeholder="Query preview..."
                value={previewQuery}
                onChange={(e) => setPreviewQuery(e.target.value)}
                className="flex-1 bg-transparent text-[length:var(--text-body-sm)] text-on-surface placeholder:text-on-surface-variant focus:outline-none"
              />
            </div>
          </div>

          {previewColumns.length === 0 ? (
            <div className="flex flex-col items-center gap-2 border border-dashed border-outline-variant py-12 text-on-surface-variant">
              <Icon name="table_view" size={32} />
              <p>No tables selected — go to Step 1 to select tables</p>
            </div>
          ) : (
            <div className="overflow-auto border border-outline-variant">
              <table className="w-full border-collapse text-[length:var(--text-body-sm)]">
                <thead>
                  <tr className="bg-surface-container-low">
                    {previewColumns.map((col) => (
                      <th key={col} className="border-b border-outline-variant px-3 py-2 text-left font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.map((row, i) => (
                    <tr key={i} className="border-b border-outline-variant last:border-b-0 hover:bg-surface-container-low">
                      {previewColumns.map((col) => (
                        <td key={col} className="px-3 py-2 font-mono text-on-surface">{row[col]}</td>
                      ))}
                    </tr>
                  ))}
                  {filteredRows.length === 0 && (
                    <tr>
                      <td colSpan={previewColumns.length} className="px-3 py-8 text-center text-on-surface-variant">No matching rows</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
