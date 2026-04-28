"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { useSemanticModelStore } from "@/stores/semantic-model-store";
import { SemanticWizardStepper } from "@/components/semantic-architect/semantic-wizard-stepper";

const MOCK_DATA = [
  { id: "CUST-88392", name: "Eleanor Vance", segment: "Enterprise", firstOrder: "2023-11-04", ltv: "$45,290.00", risk: "0.05", status: "Active" },
  { id: "CUST-10495", name: "Marcus Sterling", segment: "SMB", firstOrder: "2024-01-15", ltv: "$8,450.50", risk: "0.82", status: "At Risk" },
  { id: "CUST-33201", name: "Aisha Patel", segment: "Mid-Market", firstOrder: "2023-08-22", ltv: "$12,900.00", risk: "0.12", status: "Active" },
  { id: "CUST-99214", name: null, segment: "Enterprise", firstOrder: "2024-03-10", ltv: "--", risk: "0.02", status: "Pending" },
  { id: "CUST-45882", name: "David Chen", segment: "SMB", firstOrder: "2022-11-30", ltv: "$3,210.25", risk: "0.45", status: "Active" },
];

const statusStyle: Record<string, string> = {
  Active: "bg-surface-container-high border border-outline-variant/50 text-on-surface",
  "At Risk": "bg-tertiary-fixed text-tertiary border border-tertiary-fixed-dim",
  Pending: "bg-surface-container-highest border border-outline-variant text-outline",
};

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
  const tablesCount = (modelTables[id] ?? []).length;
  const mappingsCount = (modelMappings[id] ?? []).length;
  const relationsCount = (modelRelations[id] ?? []).length;
  const rulesCount = (modelRules[id] ?? []).length;
  const metricsCount = (modelMetrics[id] ?? []).length;
  const allValid = tablesCount > 0 && mappingsCount > 0;

  const filteredData = MOCK_DATA.filter((r) =>
    !previewSearch || (r.name ?? "").toLowerCase().includes(previewSearch.toLowerCase()) || r.id.toLowerCase().includes(previewSearch.toLowerCase()),
  );
  const totalPages = Math.ceil(filteredData.length / pageSize);
  const pagedData = filteredData.slice((page - 1) * pageSize, page * pageSize);

  if (!model) return <div className="p-8 text-on-surface-variant">Loading...</div>;

  return (
    <div className="flex flex-col h-[calc(100vh-var(--topbar-height))] overflow-hidden">
      <div className="px-8 pt-4 shrink-0">
        <SemanticWizardStepper currentStep={7} />
      </div>
      <div className="flex-1 overflow-y-auto">
        <div className="p-8 lg:p-12 max-w-[1600px] mx-auto">
          {/* Page Header */}
          <div className="mb-10 max-w-5xl">
            <h1 className="font-display text-5xl md:text-6xl font-bold tracking-tighter text-on-surface mb-4 uppercase">
              Model Blueprint Preview
            </h1>
            <p className="font-body text-lg text-on-surface-variant max-w-2xl border-l-4 border-primary pl-4">
              Final validation stage. Review the entity-relationship topology and verify the synthesized data preview before deploying.
            </p>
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
                <table className="w-full text-left border-collapse whitespace-nowrap">
                  <thead>
                    <tr className="bg-surface border-b-2 border-on-surface">
                      <th className="px-6 py-4 font-headline text-xs font-bold uppercase tracking-widest text-on-surface sticky left-0 bg-surface z-10 border-r border-outline-variant/15">Customer ID</th>
                      <th className="px-6 py-4 font-label text-xs font-bold uppercase tracking-wider text-outline-variant">Full Name</th>
                      <th className="px-6 py-4 font-label text-xs font-bold uppercase tracking-wider text-outline-variant">Segment</th>
                      <th className="px-6 py-4 font-label text-xs font-bold uppercase tracking-wider text-outline-variant">First Order</th>
                      <th className="px-6 py-4 font-label text-xs font-bold uppercase tracking-wider text-primary bg-primary/5 border-l border-primary/20">LTV (Computed)</th>
                      <th className="px-6 py-4 font-label text-xs font-bold uppercase tracking-wider text-primary bg-primary/5 border-r border-primary/20">Risk Score</th>
                      <th className="px-6 py-4 font-label text-xs font-bold uppercase tracking-wider text-outline-variant">Status</th>
                    </tr>
                  </thead>
                  <tbody className="font-body text-sm text-on-surface divide-y divide-outline-variant/15">
                    {pagedData.map((row) => (
                      <tr key={row.id} className="hover:bg-surface-container-low transition-colors group">
                        <td className="px-6 py-4 font-mono text-xs text-outline sticky left-0 bg-surface-container-lowest group-hover:bg-surface-container-low border-r border-outline-variant/15">{row.id}</td>
                        <td className={`px-6 py-4 ${row.name ? "font-medium" : "opacity-50 italic text-outline"}`}>{row.name ?? "Null"}</td>
                        <td className="px-6 py-4">{row.segment}</td>
                        <td className="px-6 py-4 text-on-surface-variant text-xs">{row.firstOrder}</td>
                        <td className={`px-6 py-4 font-mono bg-primary/5 border-l border-primary/20 ${row.ltv === "--" ? "text-outline" : ""}`}>{row.ltv}</td>
                        <td className={`px-6 py-4 font-mono bg-primary/5 border-r border-primary/20 ${parseFloat(row.risk) > 0.7 ? "text-tertiary-container" : ""}`}>{row.risk}</td>
                        <td className="px-6 py-4">
                          <span className={`inline-block px-2 py-1 text-[10px] font-label uppercase tracking-widest ${statusStyle[row.status] ?? "bg-surface-container-high text-on-surface"}`}>
                            {row.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="p-3 border-t border-outline-variant/15 flex justify-between items-center text-xs font-label text-outline bg-surface-container-low">
                <span>Showing {(page - 1) * pageSize + 1}-{Math.min(page * pageSize, filteredData.length)} of {filteredData.length} sample rows</span>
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
  );
}
