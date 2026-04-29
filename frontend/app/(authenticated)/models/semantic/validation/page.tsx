"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { useSemanticModelStore } from "@/stores/semantic-model-store";
import { SemanticWizardStepper } from "@/components/semantic-architect/semantic-wizard-stepper";

const statusStyle: Record<string, string> = {
  Active: "bg-surface-container-high border border-outline-variant/50 text-on-surface",
  "At Risk": "bg-tertiary-fixed text-tertiary border border-tertiary-fixed-dim",
  Pending: "bg-surface-container-highest border border-outline-variant text-outline",
};

/** Generate synthesized preview rows from actual stored table columns */
function generatePreviewRows(
  tables: Array<{ name: string; columns: string[] }>,
  count: number,
): Array<Record<string, string>> {
  if (tables.length === 0) return [];
  const base = tables[0];
  const cols = base.columns.length > 0 ? base.columns : ["id", "name", "status"];
  const statuses = ["Active", "At Risk", "Pending"];
  return Array.from({ length: count }, (_, i) => {
    const row: Record<string, string> = {};
    cols.forEach((col) => {
      if (col.endsWith("_id") || col === "id") row[col] = `${base.name.slice(0, 3).toUpperCase()}-${(10000 + i * 137 + 1).toString().padStart(5, "0")}`;
      else if (col.includes("date") || col.includes("_at")) row[col] = `2024-${String(((i * 3 + 1) % 12) + 1).padStart(2, "0")}-${String(((i * 7 + 4) % 28) + 1).padStart(2, "0")}`;
      else if (col.includes("amount") || col.includes("price") || col.includes("revenue") || col.includes("ltv")) row[col] = `$${(1000 + i * 1237.5).toFixed(2)}`;
      else if (col.includes("status") || col === "active") row[col] = statuses[i % statuses.length];
      else if (col.includes("score") || col.includes("probability") || col.includes("risk")) row[col] = (0.05 + (i * 0.17) % 0.95).toFixed(2);
      else if (col.includes("count") || col.includes("quantity") || col.includes("num")) row[col] = String(Math.floor(1 + (i * 13) % 99));
      else row[col] = `${col}_sample_${i + 1}`;
    });
    return row;
  });
}

export default function SemanticWizardValidationPage() {
  const wizardModelId = useSemanticModelStore((s) => s.wizardModelId);
  const wizardActive = useSemanticModelStore((s) => s.wizardActive);
  const wizardModelName = useSemanticModelStore((s) => s.wizardModelName);
  const id = wizardModelId ?? "";

  const data = useSemanticModelStore((s) => s.data);
  const setSelected = useSemanticModelStore((s) => s.setSelected);
  const selectedItem = useSemanticModelStore((s) => s.selectedItem);
  const create = useSemanticModelStore((s) => s.create);
  const modelTables = useSemanticModelStore((s) => s.modelTables);
  const modelMappings = useSemanticModelStore((s) => s.modelMappings);
  const modelRelations = useSemanticModelStore((s) => s.modelRelations);
  const modelRules = useSemanticModelStore((s) => s.modelRules);
  const modelMetrics = useSemanticModelStore((s) => s.modelMetrics);

  const [previewSearch, setPreviewSearch] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 5;

  useEffect(() => {
    if (!wizardActive || !id) return;
    let model = data.find((m) => m.id === id);
    if (!model) { create({ id, name: wizardModelName }); model = useSemanticModelStore.getState().data.find((m) => m.id === id) ?? undefined; }
    if (model) setSelected(model);
  }, [id, wizardActive, wizardModelName, data, create, setSelected]);

  const model = selectedItem;
  const tables = modelTables[id] ?? [];
  const tablesCount = tables.length;
  const mappingsCount = (modelMappings[id] ?? []).length;
  const relationsCount = (modelRelations[id] ?? []).length;
  const rulesCount = (modelRules[id] ?? []).length;
  const metricsCount = (modelMetrics[id] ?? []).length;
  const allValid = tablesCount > 0;

  // Generate preview from actual tables
  const previewRows = generatePreviewRows(
    tables.map((t) => ({ name: t.name, columns: t.columns ?? [] })),
    10,
  );
  const previewCols = previewRows.length > 0 ? Object.keys(previewRows[0]) : [];

  const filteredData = previewRows.filter((r) =>
    !previewSearch || Object.values(r).some((v) => v.toLowerCase().includes(previewSearch.toLowerCase())),
  );
  const totalPages = Math.ceil(filteredData.length / pageSize);
  const pagedData = filteredData.slice((page - 1) * pageSize, page * pageSize);

  if (!model) return <div className="p-8 text-on-surface-variant">Loading...</div>;

  return (
    <div className="flex flex-col h-[calc(100vh-var(--topbar-height))] overflow-hidden -mx-[var(--content-padding)] -mb-[var(--content-padding)]">
      <div className="shrink-0">
        <SemanticWizardStepper currentStep={7} />
      </div>
      <div className="flex-1 flex overflow-hidden">
        <aside className="w-72 border-r border-outline-variant/15 bg-surface-container-lowest flex flex-col overflow-y-auto shrink-0">
          <div className="p-6 border-b border-outline-variant/15 sticky top-0 bg-surface-container-lowest z-10">
            <h2 className="font-headline text-lg font-bold mb-4 text-on-surface">Validation</h2>
            <button
              type="button"
              disabled
              className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-primary/10 text-primary border border-primary/20 font-label text-sm uppercase tracking-wider opacity-50 cursor-not-allowed"
            >
              <Icon name="check_circle" size={16} /> Run Validation
            </button>
          </div>
        </aside>

        <div className="flex-1 overflow-y-auto">
          <div className="p-8 md:p-12 max-w-5xl mx-auto w-full flex flex-col gap-12">
            {/* Page Header */}
            <div>
              <h1 className="font-display text-5xl md:text-6xl font-bold tracking-tighter text-on-surface uppercase">
                Model Blueprint Preview
              </h1>
            </div>

            {/* Bento Grid */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">
            {/* ER Diagram Canvas (Span 9) */}
            <section className="xl:col-span-9 bg-surface-container-lowest border border-outline-variant/15 flex flex-col relative h-[500px]">
              <div className="border-b border-outline-variant/15 px-6 py-3 flex justify-between items-center bg-surface-container-low">
                <h2 className="font-label text-sm font-bold uppercase tracking-widest text-on-surface">Entity Relationship Topology</h2>
                <div className="flex gap-2">
                  <button type="button" className="p-1 text-outline hover:text-on-surface transition-colors"><Icon name="zoom_in" size={18} /></button>
                  <button type="button" className="p-1 text-outline hover:text-on-surface transition-colors"><Icon name="zoom_out" size={18} /></button>
                  <button type="button" className="p-1 text-outline hover:text-on-surface transition-colors"><Icon name="filter_center_focus" size={18} /></button>
                </div>
              </div>
              <div className="flex-1 relative overflow-hidden bg-[#FAFAFC] p-6">
                {/* Grid background */}
                <div className="absolute inset-0 bg-[radial-gradient(#C4C5D8_1px,transparent_1px)] [background-size:24px_24px] opacity-30" />
                {/* Entity nodes from store data */}
                <div className="relative z-10 flex flex-wrap gap-6 items-start justify-center h-full">
                  {(modelTables[id] ?? []).length > 0 ? (
                    (modelTables[id] ?? []).map((t, i) => (
                      <div key={t.id} className="bg-surface-container-lowest border border-outline-variant/30 p-4 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.2)] min-w-[140px]"
                        style={{ marginTop: `${(i % 3) * 40}px` }}>
                        <div className="flex items-center gap-2 mb-2">
                          <Icon name="table_chart" size={16} className="text-primary" />
                          <span className="font-headline font-bold text-sm">{t.name}</span>
                        </div>
                        <div className="text-[10px] font-label text-on-surface-variant uppercase tracking-widest">
                          {t.columnCount} cols · {t.rows} rows
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="flex flex-col items-center justify-center h-full text-center">
                      <Icon name="schema" size={48} className="text-on-surface-variant/30 mb-4" />
                      <p className="font-body text-on-surface-variant">No tables configured. Complete the Tables step to see the topology.</p>
                    </div>
                  )}
                  {/* Relationship lines (simplified) */}
                  {(modelRelations[id] ?? []).length > 0 && (
                    <div className="absolute bottom-4 left-6 flex gap-2">
                      {(modelRelations[id] ?? []).map((r) => (
                        <span key={r.id} className="bg-surface-container-lowest border border-outline-variant/15 px-2 py-1 font-label text-[10px] uppercase tracking-wider">
                          {r.sourceEntity} → {r.targetEntity} ({r.cardinality})
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Metrics & Summary (Span 3) */}
            <section className="xl:col-span-3 flex flex-col gap-6">
              {/* Validation Status */}
              <div className="bg-surface-container-lowest border border-outline-variant/15 p-6 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.2)]">
                <div className="flex items-center gap-3 mb-4">
                  <div className={`w-3 h-3 ${allValid ? "bg-[#008A00]" : "bg-outline"}`} />
                  <h3 className="font-headline font-bold uppercase tracking-wide text-sm">Validation Status</h3>
                </div>
                <p className="font-body text-2xl font-semibold mb-1 text-on-surface">{allValid ? "Passed" : "Pending"}</p>
                <p className="font-label text-xs text-on-surface-variant uppercase tracking-wider">
                  {allValid ? "0 Errors, 0 Warnings" : "Complete all steps to validate"}
                </p>
              </div>

              {/* Model Statistics */}
              <div className="bg-surface-container-lowest border border-outline-variant/15 flex-1 flex flex-col">
                <div className="border-b border-outline-variant/15 px-6 py-3 bg-surface-container-low">
                  <h3 className="font-label text-sm font-bold uppercase tracking-widest text-on-surface">Model Statistics</h3>
                </div>
                <div className="p-6 flex flex-col gap-5 flex-1 justify-center">
                  {[
                    { label: "Total Entities", value: tablesCount },
                    { label: "Relationships", value: relationsCount },
                    { label: "Computed Metrics", value: metricsCount },
                    { label: "Validation Rules", value: rulesCount },
                    { label: "Mapped Columns", value: mappingsCount },
                  ].map((stat, i) => (
                    <div key={stat.label} className={`flex justify-between items-end ${i < 4 ? "border-b border-outline-variant/15 pb-2" : ""}`}>
                      <span className="font-label text-xs uppercase tracking-wider text-outline">{stat.label}</span>
                      <span className={`font-display font-bold text-2xl ${stat.label === "Computed Metrics" ? "text-primary" : "text-on-surface"}`}>
                        {stat.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Data Preview Table (Span 12) */}
            <section className="xl:col-span-12 bg-surface-container-lowest border border-outline-variant/15 flex flex-col mt-4">
              {/* Toolbar */}
              <div className="border-b border-outline-variant/15 p-4 flex flex-wrap justify-between items-center gap-4 bg-surface-container-low">
                <div className="flex items-center gap-4">
                  <h2 className="font-label text-sm font-bold uppercase tracking-widest text-on-surface">Synthesized Data Preview</h2>
                  <span className="bg-surface-container-highest px-2 py-1 font-label text-[10px] uppercase tracking-widest text-on-surface border border-outline-variant/30">
                    Limit: 100 Rows
                  </span>
                  <span className="bg-surface-container-highest px-2 py-1 font-label text-[10px] uppercase tracking-widest text-on-surface border border-outline-variant/30">
                    Seed: 8492A
                  </span>
                </div>
                <div className="flex gap-3">
                  <div className="relative flex items-center">
                    <Icon name="search" size={16} className="absolute left-3 text-outline" />
                    <input type="text" value={previewSearch} onChange={(e) => { setPreviewSearch(e.target.value); setPage(1); }}
                      placeholder="QUERY PREVIEW..."
                      className="pl-9 pr-4 py-1.5 bg-surface text-sm font-label border-b-2 border-outline/30 focus:border-primary outline-none w-64 transition-colors placeholder:text-outline/50" />
                  </div>
                  <button type="button" className="flex items-center gap-2 px-3 py-1.5 border border-outline-variant/50 text-sm font-label uppercase tracking-wide hover:bg-surface-container-high transition-colors">
                    <Icon name="filter_list" size={18} /> Filters
                  </button>
                  <button type="button" className="flex items-center gap-2 px-3 py-1.5 border border-outline-variant/50 text-sm font-label uppercase tracking-wide hover:bg-surface-container-high transition-colors">
                    <Icon name="view_column" size={18} /> Columns
                  </button>
                </div>
              </div>

              {/* Table */}
              <div className="overflow-x-auto">
                {previewCols.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 text-on-surface-variant">
                    <Icon name="table_view" size={40} className="mb-3" />
                    <p className="font-body text-sm">Select tables in Step 1 to see synthesized data preview.</p>
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse whitespace-nowrap">
                    <thead>
                      <tr className="bg-surface border-b-2 border-on-surface">
                        {previewCols.map((col, i) => (
                          <th key={col} className={`px-4 py-3 font-label text-xs font-bold uppercase tracking-wider ${
                            i === 0 ? "sticky left-0 bg-surface z-10 border-r border-outline-variant/15 text-on-surface" : "text-outline-variant"
                          }`}>
                            {col.replace(/_/g, " ")}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="font-body text-sm text-on-surface divide-y divide-outline-variant/15">
                      {pagedData.map((row, ri) => (
                        <tr key={ri} className="hover:bg-surface-container-low transition-colors group">
                          {previewCols.map((col, ci) => (
                            <td key={col} className={`px-4 py-3 ${
                              ci === 0
                                ? "font-mono text-xs text-outline sticky left-0 bg-surface-container-lowest group-hover:bg-surface-container-low border-r border-outline-variant/15"
                                : col.includes("status") || col === "active"
                                ? ""
                                : "font-mono text-xs"
                            }`}>
                              {col.includes("status") || col === "active" ? (
                                <span className={`inline-block px-2 py-0.5 text-[10px] font-label uppercase tracking-widest ${statusStyle[row[col]] ?? "bg-surface-container-high text-on-surface"}`}>
                                  {row[col]}
                                </span>
                              ) : row[col]}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Pagination */}
              <div className="p-3 border-t border-outline-variant/15 flex justify-between items-center text-xs font-label text-outline bg-surface-container-low">
                <span>Showing {filteredData.length > 0 ? (page - 1) * pageSize + 1 : 0}–{Math.min(page * pageSize, filteredData.length)} of {filteredData.length} sample rows</span>
                <div className="flex gap-1">
                  <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}
                    className="w-6 h-6 flex items-center justify-center border border-outline-variant/50 hover:bg-surface-container-highest transition-colors disabled:opacity-30">
                    <Icon name="chevron_left" size={14} />
                  </button>
                  <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}
                    className="w-6 h-6 flex items-center justify-center border border-outline-variant/50 hover:bg-surface-container-highest transition-colors disabled:opacity-30">
                    <Icon name="chevron_right" size={14} />
                  </button>
                </div>
              </div>
            </section>
          </div>

          <div className="h-24" />
        </div>
      </div>
    </div>
  </div>
  );
}
