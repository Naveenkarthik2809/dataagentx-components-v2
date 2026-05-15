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
import { MOCK_PREVIEW } from "@/lib/semantic-architect/mock-data/wizard-pages";
import { validateMetric } from "@/lib/semantic-architect/validators";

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
  const ensureWizardModel = useSemanticModelStore((s) => s.ensureWizardModel);
  const wizardStepSaving = useSemanticModelStore((s) => s.wizardStepSaving);
  const wizardStepSaveError = useSemanticModelStore((s) => s.wizardStepSaveError);
  const modelMetrics = useSemanticModelStore((s) => s.modelMetrics);
  const modelTables = useSemanticModelStore((s) => s.modelTables);
  const addMetric = useSemanticModelStore((s) => s.addMetric);
  const updateMetric = useSemanticModelStore((s) => s.updateMetric);
  const removeMetric = useSemanticModelStore((s) => s.removeMetric);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [editorOpen, setEditorOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"visual" | "sql" | "ai">("visual");
  const [search, setSearch] = useState("");
  const [previewOpen, setPreviewOpen] = useState(true);
  const [editorHover, setEditorHover] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!wizardActive || !id) return;
    ensureWizardModel();
    const model = useSemanticModelStore.getState().data.find((m) => m.id === id);
    if (model) setSelected(model);
  }, [id, wizardActive, ensureWizardModel, setSelected]);

  const model = selectedItem;
  const metrics: Metric[] = modelMetrics[id] ?? [];
  const tables = modelTables[id] ?? [];
  const entityNames = tables.map((t) => t.name);
  const filtered = metrics.filter((m) =>
    m.name.toLowerCase().includes(search.toLowerCase()),
  );

  const resetForm = useCallback(() => {
    setForm(emptyForm);
    setSelectedId(null);
    setFormErrors({});
  }, []);

  const handleSelect = useCallback((metric: Metric) => {
    setSelectedId(metric.id);
    setEditorOpen(true);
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
    setEditorOpen(true);
  }, [resetForm]);

  const handleSave = useCallback(() => {
    if (!form.name.trim()) return;

    // Auto-generate expression from Visual Picker fields when the user hasn't
    // written a SQL expression — e.g. "SUM(employee_salary.*)"
    const resolvedExpression =
      form.expression.trim() ||
      (form.entity && form.aggregation
        ? `${form.aggregation}(${form.entity}.*)`
        : "");

    const resolvedForm = { ...form, expression: resolvedExpression };

    const metricToValidate: Metric = {
      id: selectedId ?? `sm-metric-${Date.now()}`,
      ...resolvedForm,
    };

    const existingNames = metrics
      .filter((m) => m.id !== selectedId)
      .map((m) => m.name);

    const result = validateMetric(metricToValidate, existingNames);
    if (!result.valid) {
      setFormErrors(result.errors);
      // Switch to the SQL tab so expression errors are visible
      if (result.errors.expression) setActiveTab("sql");
      return;
    }

    setFormErrors({});

    if (selectedId) {
      updateMetric(id, selectedId, { ...resolvedForm });
    } else {
      addMetric(id, { id: metricToValidate.id, ...resolvedForm });
    }
    resetForm();
    setEditorOpen(false);
  }, [id, selectedId, form, metrics, addMetric, updateMetric, resetForm]);

  const handleDelete = useCallback(
    (metricId: string) => {
      removeMetric(id, metricId);
      if (selectedId === metricId) { resetForm(); setEditorOpen(false); }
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

      {/* Save error banner */}
      {wizardStepSaveError && (
        <div className="px-8 py-2 bg-error/10 border-b border-error/20 flex items-center gap-2">
          <Icon name="error_outline" size={16} className="text-error shrink-0" />
          <p className="font-body text-sm text-error flex-1">{wizardStepSaveError}</p>
          <button
            type="button"
            onClick={() => useSemanticModelStore.setState({ wizardStepSaveError: null })}
            className="text-error/70 hover:text-error transition-colors"
          >
            <Icon name="close" size={14} />
          </button>
        </div>
      )}

      <div className="flex-1 flex overflow-hidden relative">
        {/* Saving overlay */}
        {wizardStepSaving && (
          <div className="absolute inset-0 bg-surface/50 z-20 flex items-center justify-center">
            <div className="flex items-center gap-2 px-4 py-2 bg-surface-container-lowest border border-outline-variant/30 shadow-brutalist">
              <Icon name="sync" size={16} className="text-primary animate-spin" />
              <span className="font-label text-xs uppercase tracking-widest text-on-surface">Saving metrics…</span>
            </div>
          </div>
        )}
        {/* ── Left Sidebar (w-72) ── */}
        <aside className="w-64 border-r border-outline-variant/15 bg-surface-container-lowest flex flex-col overflow-y-auto shrink-0">
          <div className="px-4 pt-2 pb-3 border-b border-outline-variant/15 sticky top-0 bg-surface-container-lowest z-10">
            <h2 className="font-headline text-base font-bold mb-3 text-on-surface">Defined Metrics</h2>
            <button
              type="button"
              onClick={handleAdd}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-primary/10 text-primary hover:bg-primary/20 transition-colors border border-primary/20 font-label text-xs uppercase tracking-wider"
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
          {!editorOpen ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center max-w-sm px-6">
                <div className="w-16 h-16 bg-surface-container-low border border-outline-variant/15 flex items-center justify-center mx-auto mb-5">
                  <Icon name="functions" size={30} className="text-on-surface-variant/30" />
                </div>
                {metrics.length === 0 ? (
                  <>
                    <h3 className="font-headline text-xl font-bold text-on-surface mb-2">No metrics yet</h3>
                    <p className="font-body text-sm text-on-surface-variant mb-6">
                      Define computed metrics like revenue, counts, and averages to power analytics on your model.
                    </p>
                  </>
                ) : (
                  <>
                    <h3 className="font-headline text-xl font-bold text-on-surface mb-2">Metric saved</h3>
                    <p className="font-body text-sm text-on-surface-variant mb-6">
                      Select a metric from the sidebar to edit it, or add a new one.
                    </p>
                  </>
                )}
                <button
                  type="button"
                  onClick={handleAdd}
                  className="px-6 py-3 bg-primary text-on-primary font-label text-sm uppercase tracking-wider shadow-[3px_3px_0px_0px_rgba(196,197,216,0.4)] hover:shadow-none hover:translate-x-0.5 hover:translate-y-0.5 transition-all"
                >
                  + Add Metric
                </button>
              </div>
            </div>
          ) : (
          <div className="p-[5px] w-full flex flex-col gap-3">
            {/* Editor Card */}
            <div className="bg-surface-container-lowest border border-outline-variant/15 shadow-[8px_8px_0px_0px_rgba(196,197,216,0.4)]">

              {/* Tab bar — top right */}
              <div className="flex items-center justify-end border-b border-outline-variant/15 px-4">
                {([
                  { key: "visual" as const, label: "Visual Picker", icon: "tune" },
                  { key: "sql" as const, label: "SQL Editor", icon: "code" },
                  { key: "ai" as const, label: "AI Assistant", icon: "auto_awesome" },
                ]).map((tab) => (
                  <button key={tab.key} type="button" onClick={() => setActiveTab(tab.key)}
                    className={`flex items-center gap-1.5 px-4 py-3 font-label text-[10px] uppercase tracking-widest border-b-2 -mb-px transition-colors ${
                      activeTab === tab.key ? "border-primary text-primary" : "border-transparent text-on-surface-variant hover:text-on-surface"
                    }`}>
                    <Icon name={tab.icon} size={14} /> {tab.label}
                  </button>
                ))}
              </div>

              {/* Metric Name row — always visible */}
              <div className="flex items-center gap-4 px-6 pt-5 pb-4 border-b border-outline-variant/15">
                <div className="w-10 h-10 flex items-center justify-center bg-primary/10 text-primary shrink-0">
                  <Icon name="functions" size={22} />
                </div>
                <div className="flex-1">
                  <input type="text" value={form.name}
                    onChange={(e) => { setForm((p) => ({ ...p, name: e.target.value })); setFormErrors((prev) => { const { name, ...rest } = prev; return rest; }); }}
                    placeholder="Metric Name"
                    className={`bg-transparent border-0 border-b-2 ${formErrors.name ? "border-error" : "border-outline focus:border-primary"} text-on-surface font-headline text-2xl font-bold p-1 outline-none transition-colors w-full`} />
                  {formErrors.name && (
                    <p className="font-body text-xs text-error mt-1">{formErrors.name}</p>
                  )}
                </div>
                {form.entity && (
                  <span className="bg-surface-container-high px-2 py-1 font-label text-[10px] uppercase tracking-widest text-on-surface-variant shrink-0">{form.entity}</span>
                )}
              </div>

              {/* Visual tab: Properties configuration */}
              {activeTab === "visual" && (
                <div className="px-6 py-5">
                  <div className="flex items-center gap-4 bg-surface p-3">
                    <div className="flex-1">
                      <label className="font-label text-xs uppercase tracking-widest text-on-surface-variant block mb-1">Entity</label>
                      <select value={form.entity} onChange={(e) => { setForm((p) => ({ ...p, entity: e.target.value })); setFormErrors((prev) => { const { entity, ...rest } = prev; return rest; }); }}
                        className={`w-full appearance-none bg-surface-container-low border-b-2 ${formErrors.entity ? "border-error" : "border-outline focus:border-primary"} text-on-surface font-body text-sm p-2 outline-none transition-colors`}>
                        <option value="">Select entity...</option>
                        {entityNames.map((e) => <option key={e} value={e}>{e}</option>)}
                      </select>
                      {formErrors.entity && (
                        <p className="font-body text-xs text-error mt-1">{formErrors.entity}</p>
                      )}
                    </div>
                    <div className="flex-1">
                      <label className="font-label text-xs uppercase tracking-widest text-on-surface-variant block mb-1">Aggregation</label>
                      <select value={form.aggregation} onChange={(e) => setForm((p) => ({ ...p, aggregation: e.target.value as AggregationType }))}
                        className="w-full appearance-none bg-surface-container-low border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors">
                        {AGGREGATIONS.map((a) => <option key={a} value={a}>{a}</option>)}
                      </select>
                    </div>
                    <div className="flex-1">
                      <label className="font-label text-xs uppercase tracking-widest text-on-surface-variant block mb-1">Data Type</label>
                      <select value={form.dataType} onChange={(e) => setForm((p) => ({ ...p, dataType: e.target.value as MetricDataType }))}
                        className="w-full appearance-none bg-surface-container-low border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors">
                        {DATA_TYPES.map((d) => <option key={d} value={d}>{d.charAt(0).toUpperCase() + d.slice(1)}</option>)}
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* SQL tab: Code editor */}
              {activeTab === "sql" && (
                <div className="relative" onMouseEnter={() => setEditorHover(true)} onMouseLeave={() => setEditorHover(false)}>
                  <div className="flex">
                    <div className="bg-[#252526] text-[#858585] text-right select-none py-4 px-3 font-mono text-sm leading-6 shrink-0">
                      {LINE_NUMBERS.map((n) => <div key={n}>{n}</div>)}
                    </div>
                    <div className="flex-1 relative">
                      <textarea value={form.expression}
                        onChange={(e) => { setForm((p) => ({ ...p, expression: e.target.value })); setFormErrors((prev) => { const { expression, ...rest } = prev; return rest; }); }}
                        placeholder={"-- Define your metric expression\n-- e.g. SUM(orders.revenue_amount) * (1 + tax_rate)"}
                        className={`w-full bg-[#1E1E1E] text-[#cdd6f4] font-mono text-sm p-4 outline-none min-h-[380px] border-0 resize-none leading-6 ${formErrors.expression ? "ring-1 ring-error" : ""}`}
                        spellCheck={false} />
                      {editorHover && (
                        <div className="absolute top-3 right-3 flex gap-2">
                          <button type="button" onClick={handleCopy} className="bg-[#252526] text-[#858585] hover:text-white px-2 py-1 text-xs font-mono border border-[#3e3e42] transition-colors">Copy</button>
                          <button type="button" className="bg-[#252526] text-[#858585] hover:text-white px-2 py-1 text-xs font-mono border border-[#3e3e42] transition-colors">Format</button>
                        </div>
                      )}
                    </div>
                  </div>
                  {formErrors.expression && (
                    <p className="font-body text-xs text-error px-4 py-1 bg-error/5">{formErrors.expression}</p>
                  )}
                </div>
              )}

              {/* AI tab */}
              {activeTab === "ai" && (
                <div className="p-6">
                  <div className="bg-surface-container-low border border-outline-variant/15 p-6 flex flex-col gap-4">
                    <div className="flex items-center gap-2">
                      <Icon name="auto_awesome" size={18} className="text-primary" />
                      <h4 className="font-label text-sm uppercase tracking-widest text-on-surface">AI Assistant</h4>
                    </div>
                    <p className="font-body text-sm text-on-surface-variant">Describe the metric you want to define and let AI generate the expression.</p>
                    <textarea placeholder="e.g. Total revenue from completed orders, grouped by month..."
                      className="w-full bg-surface-container-lowest border-b-2 border-outline focus:border-primary font-body text-sm p-3 outline-none min-h-[120px] resize-none transition-colors" />
                    <button type="button" className="self-start flex items-center gap-2 px-4 py-2 bg-primary text-on-primary font-label text-xs uppercase tracking-wider">
                      <Icon name="auto_awesome" size={14} /> Generate
                    </button>
                  </div>
                </div>
              )}

              {/* Bottom Actions */}
              <div className="flex justify-end gap-4 px-6 py-4 border-t border-outline-variant/15">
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
            </div>{/* close Editor Card */}
          </div>
          )}
        </div>
      </div>
    </div>
  );
}
