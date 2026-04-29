"use client";

import { useEffect, useState, useCallback } from "react";
import { Icon } from "@/components/ui/icon";
import {
  useSemanticModelStore,
  type Metric,
  type AggregationType,
  type MetricDataType,
} from "@/stores/semantic-model-store";
import { SemanticWizardStepper } from "@/components/semantic-architect/semantic-wizard-stepper";
import { AGGREGATIONS, METRIC_DATA_TYPES, LINE_NUMBERS } from "@/lib/semantic-architect/constants";
import { FALLBACK_ENTITIES, MOCK_PREVIEW } from "@/lib/semantic-architect/mock-data/wizard-pages";

const DATA_TYPES = METRIC_DATA_TYPES;

const emptyForm = {
  name: "",
  entity: "",
  aggregation: "SUM" as AggregationType,
  dataType: "decimal" as MetricDataType,
  expression: "",
};

export default function SemanticWizardMetricsPage() {
  const wizardModelId = useSemanticModelStore((s) => s.wizardModelId);
  const wizardActive = useSemanticModelStore((s) => s.wizardActive);
  const wizardModelName = useSemanticModelStore((s) => s.wizardModelName);
  const id = wizardModelId ?? "";

  const data = useSemanticModelStore((s) => s.data);
  const setSelected = useSemanticModelStore((s) => s.setSelected);
  const selectedItem = useSemanticModelStore((s) => s.selectedItem);
  const create = useSemanticModelStore((s) => s.create);
  const modelMetrics = useSemanticModelStore((s) => s.modelMetrics);
  const modelTables = useSemanticModelStore((s) => s.modelTables);
  const addMetric = useSemanticModelStore((s) => s.addMetric);
  const updateMetric = useSemanticModelStore((s) => s.updateMetric);
  const removeMetric = useSemanticModelStore((s) => s.removeMetric);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [search, setSearch] = useState("");
  const [previewOpen, setPreviewOpen] = useState(true);
  const [editorHover, setEditorHover] = useState(false);

  useEffect(() => {
    if (!wizardActive || !id) return;
    let model = data.find((m) => m.id === id);
    if (!model) {
      create({ id, name: wizardModelName });
      model = useSemanticModelStore.getState().data.find((m) => m.id === id) ?? undefined;
    }
    if (model) setSelected(model);
  }, [id, wizardActive, wizardModelName, data, create, setSelected]);

  const model = selectedItem;
  const metrics: Metric[] = modelMetrics[id] ?? [];
  const tables = modelTables[id] ?? [];
  const entityNames = tables.length > 0 ? tables.map((t) => t.name) : FALLBACK_ENTITIES;
  const filtered = metrics.filter((m) =>
    m.name.toLowerCase().includes(search.toLowerCase()),
  );

  const resetForm = useCallback(() => {
    setForm(emptyForm);
    setSelectedId(null);
  }, []);

  const handleSelect = useCallback((metric: Metric) => {
    setSelectedId(metric.id);
    setForm({
      name: metric.name,
      entity: metric.entity,
      aggregation: metric.aggregation,
      dataType: metric.dataType,
      expression: metric.expression,
    });
  }, []);

  const handleAdd = useCallback(() => {
    resetForm();
  }, [resetForm]);

  const handleSave = useCallback(() => {
    if (!form.name.trim()) return;
    if (selectedId) {
      updateMetric(id, selectedId, { ...form });
    } else {
      const newMetric: Metric = { id: `sm-metric-${Date.now()}`, ...form };
      addMetric(id, newMetric);
    }
    resetForm();
  }, [id, selectedId, form, addMetric, updateMetric, resetForm]);

  const handleDelete = useCallback(
    (metricId: string) => {
      removeMetric(id, metricId);
      if (selectedId === metricId) resetForm();
    },
    [id, selectedId, removeMetric, resetForm],
  );

  const handleCopy = useCallback(() => {
    navigator.clipboard.writeText(form.expression);
  }, [form.expression]);

  if (!model) return <div className="p-8 text-on-surface-variant">Loading...</div>;

  return (
    <div className="flex flex-col h-[calc(100vh-var(--topbar-height))] overflow-hidden -mx-[var(--content-padding)] -mb-[var(--content-padding)]">
      <div className="shrink-0">
        <SemanticWizardStepper currentStep={5} />
      </div>
      <div className="flex-1 flex overflow-hidden">
        {/* ── Left Sidebar (w-72) ── */}
        <aside className="w-72 border-r border-outline-variant/15 bg-surface-container-lowest flex flex-col overflow-y-auto shrink-0">
          <div className="p-6 border-b border-outline-variant/15 sticky top-0 bg-surface-container-lowest z-10">
            <h2 className="font-headline text-lg font-bold mb-4 text-on-surface">Defined Metrics</h2>
            <button
              type="button"
              onClick={handleAdd}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-primary/10 text-primary hover:bg-primary/20 transition-colors border border-primary/20 font-label text-sm uppercase tracking-wider"
            >
              <Icon name="add" size={16} /> Add Metric
            </button>
          </div>
          <div className="p-4">
            <div className="relative mb-4">
              <Icon name="search" size={16} className="absolute left-2 top-1/2 -translate-y-1/2 text-on-surface-variant" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter metrics..."
                className="w-full bg-surface-container-low border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm pl-8 pr-2 py-2 outline-none transition-colors"
              />
            </div>
            <div className="flex flex-col gap-2 max-h-[calc(100vh-340px)] overflow-y-auto">
              {filtered.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleSelect(m)}
                  className={`w-full text-left p-3 transition-colors ${
                    selectedId === m.id
                      ? "border-l-4 border-primary bg-surface-container-high"
                      : "border border-outline-variant/15 border-l-4 border-l-transparent hover:bg-surface-container-low"
                  }`}
                >
                  <span className="font-label font-bold text-sm text-on-surface block">{m.name}</span>
                  <span className="font-label text-xs uppercase tracking-widest text-on-surface-variant">
                    {m.entity} · {m.aggregation}
                  </span>
                </button>
              ))}
              {filtered.length === 0 && (
                <div className="p-6 text-center">
                  <Icon name="functions" size={32} className="text-on-surface-variant/40 mb-2 mx-auto" />
                  <p className="font-body text-xs text-on-surface-variant">
                    {search ? "No matching metrics" : "No metrics defined"}
                  </p>
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* ── Main Content ── */}
        <div className="flex-1 overflow-y-auto">
          <div className="p-8 md:p-12 max-w-5xl mx-auto w-full flex flex-col gap-12">
            {/* Editor Header */}
            <div className="bg-surface-container-lowest border border-outline-variant/15 shadow-[8px_8px_0px_0px_rgba(196,197,216,0.4)] p-6">
                <div className="flex items-center gap-4 mb-4">
                  <div className="w-10 h-10 flex items-center justify-center bg-primary/10 text-primary shrink-0">
                    <Icon name="functions" size={22} />
                  </div>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Metric Name"
                    className="bg-transparent border-0 border-b-2 border-outline focus:border-primary text-on-surface font-headline text-2xl font-bold p-1 outline-none transition-colors flex-1"
                  />
                  {form.entity && (
                    <span className="bg-surface-container-high px-2 py-1 font-label text-[10px] uppercase tracking-widest text-on-surface-variant shrink-0">
                      {form.entity}
                    </span>
                  )}
                  <span className="text-on-surface-variant text-xs shrink-0">Last modified: just now</span>
                </div>

                {/* Properties Bar */}
                <div className="flex items-center gap-4 bg-surface p-3">
                  <div className="flex-1">
                    <label className="font-label text-xs uppercase tracking-widest text-on-surface-variant block mb-1">Entity</label>
                    <select
                      value={form.entity}
                      onChange={(e) => setForm((p) => ({ ...p, entity: e.target.value }))}
                      className="w-full appearance-none bg-surface-container-low border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
                    >
                      <option value="">Select entity...</option>
                      {entityNames.map((e) => (
                        <option key={e} value={e}>{e}</option>
                      ))}
                    </select>
                  </div>
                  <div className="flex-1">
                    <label className="font-label text-xs uppercase tracking-widest text-on-surface-variant block mb-1">Aggregation</label>
                    <select
                      value={form.aggregation}
                      onChange={(e) => setForm((p) => ({ ...p, aggregation: e.target.value as AggregationType }))}
                      className="w-full appearance-none bg-surface-container-low border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
                    >
                      {AGGREGATIONS.map((a) => (
                        <option key={a} value={a}>{a}</option>
                      ))}
                    </select>
                  </div>
                  <div className="flex-1">
                    <label className="font-label text-xs uppercase tracking-widest text-on-surface-variant block mb-1">Data Type</label>
                    <select
                      value={form.dataType}
                      onChange={(e) => setForm((p) => ({ ...p, dataType: e.target.value as MetricDataType }))}
                      className="w-full appearance-none bg-surface-container-low border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
                    >
                      {DATA_TYPES.map((d) => (
                        <option key={d} value={d}>{d.charAt(0).toUpperCase() + d.slice(1)}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Dark Code Editor */}
              <div
                className="border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.15)] relative"
                onMouseEnter={() => setEditorHover(true)}
                onMouseLeave={() => setEditorHover(false)}
              >
                <div className="flex">
                  {/* Line numbers gutter */}
                  <div className="bg-[#252526] text-[#858585] text-right select-none py-4 px-3 font-mono text-sm leading-6 shrink-0">
                    {LINE_NUMBERS.map((n) => (
                      <div key={n}>{n}</div>
                    ))}
                  </div>
                  {/* Editor area */}
                  <div className="flex-1 relative">
                    <textarea
                      value={form.expression}
                      onChange={(e) => setForm((p) => ({ ...p, expression: e.target.value }))}
                      placeholder={"-- Define your metric expression\n-- e.g. SUM(orders.revenue_amount) * (1 + tax_rate)"}
                      className="w-full bg-[#1E1E1E] text-[#cdd6f4] font-mono text-sm p-4 outline-none min-h-[480px] border-0 resize-none leading-6"
                      spellCheck={false}
                    />
                    {/* Floating buttons on hover */}
                    {editorHover && (
                      <div className="absolute top-3 right-3 flex gap-2">
                        <button
                          type="button"
                          onClick={handleCopy}
                          className="bg-[#252526] text-[#858585] hover:text-white px-2 py-1 text-xs font-mono border border-[#3e3e42] transition-colors"
                        >
                          Copy
                        </button>
                        <button
                          type="button"
                          className="bg-[#252526] text-[#858585] hover:text-white px-2 py-1 text-xs font-mono border border-[#3e3e42] transition-colors"
                        >
                          Format
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Data Preview (collapsible) */}
            <div className="bg-surface-container-lowest border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.15)]">
                <button
                  type="button"
                  onClick={() => setPreviewOpen((p) => !p)}
                  className="w-full p-3 border-b border-outline-variant/15 flex items-center gap-2 hover:bg-surface-container-low transition-colors"
                >
                  <Icon name={previewOpen ? "expand_less" : "expand_more"} size={16} className="text-on-surface-variant" />
                  <Icon name="preview" size={16} className="text-on-surface-variant" />
                  <span className="font-label text-xs uppercase tracking-widest text-on-surface-variant">
                    Data Preview
                  </span>
                </button>
                {previewOpen && (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b border-outline-variant/15">
                          <th className="text-left p-3 font-label text-xs uppercase tracking-widest text-on-surface-variant">Entity ID</th>
                          <th className="text-left p-3 font-label text-xs uppercase tracking-widest text-on-surface-variant">Base Amount</th>
                          <th className="text-left p-3 font-label text-xs uppercase tracking-widest text-on-surface-variant">Calculated Result</th>
                        </tr>
                      </thead>
                      <tbody>
                        {MOCK_PREVIEW.map((row) => (
                          <tr key={row.entityId} className="border-b border-outline-variant/10 hover:bg-surface-container-low transition-colors">
                            <td className="p-3 font-mono text-sm text-on-surface">{row.entityId}</td>
                            <td className="p-3 font-mono text-sm text-on-surface-variant">{row.baseAmount}</td>
                            <td className="p-3 font-mono text-sm text-primary font-bold">{row.result}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
            </div>

            {/* Bottom Actions */}
            <div className="flex justify-end gap-4 pt-6 border-t border-outline-variant/15">
              <button
                type="button"
                onClick={resetForm}
                className="px-6 py-2 border border-outline-variant bg-transparent text-on-surface font-label text-sm uppercase tracking-wider hover:bg-surface-container-low transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                className="px-6 py-2 border border-outline-variant text-on-surface font-label text-sm uppercase tracking-wider hover:bg-surface-container-low transition-colors flex items-center gap-2"
              >
                <Icon name="check_circle" size={16} /> Validate
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="px-8 py-2 bg-primary text-on-primary font-label text-sm uppercase tracking-wider shadow-[4px_4px_0px_0px_rgba(196,197,216,0.4)] hover:shadow-none hover:translate-x-1 hover:translate-y-1 active:translate-x-1 active:translate-y-1 transition-all"
              >
                Save Metric
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
