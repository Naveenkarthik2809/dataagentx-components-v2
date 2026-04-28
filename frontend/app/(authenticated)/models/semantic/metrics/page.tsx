"use client";

import { useEffect, useState, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import {
  useSemanticModelStore,
  type Metric,
  type AggregationType,
  type MetricDataType,
} from "@/stores/semantic-model-store";
import { SemanticWizardStepper } from "@/components/semantic-architect/semantic-wizard-stepper";

const AGGREGATIONS: AggregationType[] = ["SUM", "COUNT", "AVG", "MIN", "MAX"];
const DATA_TYPES: MetricDataType[] = ["decimal", "integer", "currency", "percentage"];
const MOCK_ENTITIES = ["orders", "customers", "products", "line_items"];

const MOCK_PREVIEW = [
  { entityId: "ORD-001", baseAmount: "1,250.00", result: "1,312.50" },
  { entityId: "ORD-002", baseAmount: "890.00", result: "934.50" },
  { entityId: "ORD-003", baseAmount: "2,100.00", result: "2,205.00" },
  { entityId: "ORD-004", baseAmount: "450.00", result: "472.50" },
];

const emptyForm = {
  name: "",
  entity: "",
  aggregation: "SUM" as AggregationType,
  dataType: "decimal" as MetricDataType,
  expression: "",
};

export default function SemanticWizardMetricsPage() {
  const searchParams = useSearchParams();
  const urlMode = searchParams.get("mode");

  const wizardModelId = useSemanticModelStore((s) => s.wizardModelId);
  const wizardActive = useSemanticModelStore((s) => s.wizardActive);
  const wizardModelName = useSemanticModelStore((s) => s.wizardModelName);
  const id = wizardModelId ?? "";

  const data = useSemanticModelStore((s) => s.data);
  const setSelected = useSemanticModelStore((s) => s.setSelected);
  const selectedItem = useSemanticModelStore((s) => s.selectedItem);
  const create = useSemanticModelStore((s) => s.create);
  const modelMetrics = useSemanticModelStore((s) => s.modelMetrics);
  const addMetric = useSemanticModelStore((s) => s.addMetric);
  const updateMetric = useSemanticModelStore((s) => s.updateMetric);
  const removeMetric = useSemanticModelStore((s) => s.removeMetric);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [search, setSearch] = useState("");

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
      const newMetric: Metric = {
        id: `sm-metric-${Date.now()}`,
        ...form,
      };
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

  if (!model) return <div className="p-8 text-on-surface-variant">Loading...</div>;

  return (
    <div className="flex flex-col h-[calc(100vh-var(--topbar-height))] overflow-hidden">
      <div className="px-8 pt-4 shrink-0">
        <SemanticWizardStepper currentStep={5} />
      </div>
      <div className="flex-1 overflow-y-auto">
        <div className="p-[var(--content-padding)]">
          <div className="grid grid-cols-12 gap-6">
            {/* Left: Metrics List */}
            <div className="col-span-3">
              <div className="bg-surface-container-lowest border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.15)]">
                <div className="p-4 border-b border-outline-variant/15">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface">
                      Defined Metrics
                    </h3>
                    <button
                      type="button"
                      onClick={handleAdd}
                      className="bg-primary text-on-primary font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest px-3 py-1.5 shadow-brutalist flex items-center gap-1"
                    >
                      <Icon name="add" size={16} /> Add
                    </button>
                  </div>
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search metrics..."
                    className="w-full bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
                  />
                </div>
                <div className="p-3 flex flex-col gap-2">
                  {filtered.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleSelect(m)}
                      className={`w-full text-left p-3 border transition-colors ${
                        selectedId === m.id
                          ? "border-l-4 border-primary bg-surface-container-high"
                          : "border-outline-variant/15 bg-surface-container-lowest hover:border-outline-variant/40"
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <Icon name="functions" size={16} className="text-primary" />
                        <span className="font-bold text-sm text-on-surface">{m.name}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
                          {m.entity}
                        </span>
                        <span className="bg-primary/10 text-primary px-1.5 py-0.5 font-label text-[10px] uppercase tracking-widest">
                          {m.aggregation}
                        </span>
                      </div>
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
            </div>

            {/* Right: Editor */}
            <div className="col-span-9 flex flex-col gap-6">
              {/* Editor Header */}
              <div className="bg-surface-container-lowest border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.15)] p-6">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3 flex-1">
                    <input
                      type="text"
                      value={form.name}
                      onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                      placeholder="Metric Name"
                      className="bg-transparent border-0 border-b-2 border-outline focus:border-primary text-on-surface font-headline text-[length:var(--text-title-lg)] p-1 outline-none transition-colors flex-1"
                    />
                    {form.entity && (
                      <span className="bg-surface-container-high px-2 py-1 font-label text-[10px] uppercase tracking-widest text-on-surface-variant shrink-0">
                        {form.entity}
                      </span>
                    )}
                  </div>
                  <div className="flex gap-2 shrink-0 ml-4">
                    <button
                      type="button"
                      className="border border-outline-variant/15 text-on-surface font-label text-[length:var(--text-label-sm)] uppercase tracking-widest px-4 py-2 hover:bg-surface-container-low transition-colors flex items-center gap-2"
                    >
                      <Icon name="check_circle" size={16} /> Validate
                    </button>
                    <button
                      type="button"
                      onClick={handleSave}
                      className="bg-primary text-on-primary font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest px-5 py-2 shadow-brutalist"
                    >
                      Save Metric
                    </button>
                  </div>
                </div>

                {/* Properties Bar */}
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">
                      Entity
                    </label>
                    <select
                      value={form.entity}
                      onChange={(e) => setForm((p) => ({ ...p, entity: e.target.value }))}
                      className="w-full bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
                    >
                      <option value="">Select entity...</option>
                      {MOCK_ENTITIES.map((e) => (
                        <option key={e} value={e}>{e}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">
                      Aggregation
                    </label>
                    <select
                      value={form.aggregation}
                      onChange={(e) => setForm((p) => ({ ...p, aggregation: e.target.value as AggregationType }))}
                      className="w-full bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
                    >
                      {AGGREGATIONS.map((a) => (
                        <option key={a} value={a}>{a}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">
                      Data Type
                    </label>
                    <select
                      value={form.dataType}
                      onChange={(e) => setForm((p) => ({ ...p, dataType: e.target.value as MetricDataType }))}
                      className="w-full bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
                    >
                      {DATA_TYPES.map((d) => (
                        <option key={d} value={d}>{d.charAt(0).toUpperCase() + d.slice(1)}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Code Editor */}
              <div className="bg-surface-container-lowest border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.15)]">
                <div className="p-3 border-b border-outline-variant/15 flex items-center gap-2">
                  <Icon name="code" size={16} className="text-on-surface-variant" />
                  <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                    Expression Editor
                  </span>
                </div>
                <textarea
                  value={form.expression}
                  onChange={(e) => setForm((p) => ({ ...p, expression: e.target.value }))}
                  placeholder="-- Define your metric expression&#10;-- e.g. SUM(orders.revenue_amount) * (1 + tax_rate)"
                  className="w-full bg-[#1e1e2e] text-[#cdd6f4] font-mono text-sm p-4 outline-none min-h-[200px] border-0"
                />
              </div>

              {/* Data Preview */}
              <div className="bg-surface-container-lowest border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.15)]">
                <div className="p-3 border-b border-outline-variant/15 flex items-center gap-2">
                  <Icon name="preview" size={16} className="text-on-surface-variant" />
                  <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                    Data Preview
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-outline-variant/15">
                        <th className="text-left p-3 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                          Entity ID
                        </th>
                        <th className="text-left p-3 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                          Base Amount
                        </th>
                        <th className="text-left p-3 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                          Calculated Result
                        </th>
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
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
