"use client";

import { useEffect, useState, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import {
  useSemanticModelStore,
  type ValidationRule,
  type RuleStatus,
} from "@/stores/semantic-model-store";
import { SemanticWizardStepper } from "@/components/semantic-architect/semantic-wizard-stepper";

const MOCK_ENTITIES = ["orders", "customers", "products", "line_items"];
const MOCK_FIELDS = ["order_id", "revenue_amount", "order_date", "customer_id", "status"];
const MOCK_OPERATORS = ["equals", "not equals", "greater than", "less than", "is null", "is not null", "contains"];
const ACTION_TYPES = ["Reject Record", "Flag for Review", "Set Default Value", "Log Warning"];

const statusBadge: Record<RuleStatus, string> = {
  active: "bg-primary/10 text-primary",
  failing: "bg-error/10 text-error",
  disabled: "bg-surface-container-high text-on-surface-variant",
};

const emptyForm = {
  name: "",
  description: "",
  status: "active" as RuleStatus,
  targetEntity: "",
  condition: "",
  action: "",
  sqlExpression: "",
};

export default function SemanticWizardRulesPage() {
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
  const modelRules = useSemanticModelStore((s) => s.modelRules);
  const addRule = useSemanticModelStore((s) => s.addRule);
  const updateRule = useSemanticModelStore((s) => s.updateRule);
  const removeRule = useSemanticModelStore((s) => s.removeRule);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [activeTab, setActiveTab] = useState<"visual" | "sql" | "ai">("visual");
  const [conditionField, setConditionField] = useState("");
  const [conditionOp, setConditionOp] = useState("");
  const [conditionValue, setConditionValue] = useState("");
  const [actionType, setActionType] = useState("");
  const [actionMessage, setActionMessage] = useState("");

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
  const rules: ValidationRule[] = modelRules[id] ?? [];

  const resetForm = useCallback(() => {
    setForm(emptyForm);
    setSelectedId(null);
    setConditionField("");
    setConditionOp("");
    setConditionValue("");
    setActionType("");
    setActionMessage("");
  }, []);

  const handleSelect = useCallback((rule: ValidationRule) => {
    setSelectedId(rule.id);
    setForm({
      name: rule.name,
      description: rule.description,
      status: rule.status,
      targetEntity: rule.targetEntity,
      condition: rule.condition,
      action: rule.action,
      sqlExpression: rule.sqlExpression,
    });
  }, []);

  const handleSave = useCallback(() => {
    if (!form.name.trim()) return;
    const condition = conditionField && conditionOp
      ? `${conditionField} ${conditionOp} ${conditionValue}`
      : form.condition;
    const action = actionType
      ? `${actionType}: ${actionMessage}`
      : form.action;
    const payload = { ...form, condition, action };

    if (selectedId) {
      updateRule(id, selectedId, payload);
    } else {
      const newRule: ValidationRule = {
        id: `sm-rule-${Date.now()}`,
        ...payload,
      };
      addRule(id, newRule);
    }
    resetForm();
  }, [id, selectedId, form, conditionField, conditionOp, conditionValue, actionType, actionMessage, addRule, updateRule, resetForm]);

  const handleDelete = useCallback(() => {
    if (!selectedId) return;
    removeRule(id, selectedId);
    resetForm();
  }, [id, selectedId, removeRule, resetForm]);

  if (!model) return <div className="p-8 text-on-surface-variant">Loading...</div>;

  return (
    <div className="flex flex-col h-[calc(100vh-var(--topbar-height))] overflow-hidden">
      <div className="px-8 pt-4 shrink-0">
        <SemanticWizardStepper currentStep={4} />
      </div>
      <div className="flex-1 overflow-y-auto">
        <div className="p-[var(--content-padding)]">
          <div className="grid grid-cols-3 gap-6">
            {/* Left: Rule List */}
            <div className="col-span-1">
              <div className="bg-surface-container-lowest border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.15)]">
                <div className="p-4 border-b border-outline-variant/15 flex items-center justify-between">
                  <h3 className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface">
                    Active Rules
                  </h3>
                  <button type="button" className="text-on-surface-variant hover:text-primary p-1 transition-colors">
                    <Icon name="filter_list" size={18} />
                  </button>
                </div>
                <div className="p-3 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={resetForm}
                    className="w-full border-2 border-dashed border-outline-variant/30 p-3 text-center font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:border-primary hover:text-primary transition-colors"
                  >
                    <Icon name="add" size={16} className="inline mr-1" /> New Rule
                  </button>
                  {rules.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => handleSelect(r)}
                      className={`w-full text-left p-3 border transition-colors ${
                        selectedId === r.id
                          ? "border-l-4 border-primary bg-surface-container-high"
                          : "border-outline-variant/15 bg-surface-container-lowest hover:border-outline-variant/40"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-bold text-sm text-on-surface">{r.name}</span>
                        <span className={`px-1.5 py-0.5 font-label text-[10px] uppercase tracking-widest ${statusBadge[r.status]}`}>
                          {r.status}
                        </span>
                      </div>
                      <p className="font-body text-xs text-on-surface-variant line-clamp-2 mb-1">
                        {r.description}
                      </p>
                      <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
                        {r.targetEntity}
                      </span>
                    </button>
                  ))}
                  {rules.length === 0 && (
                    <div className="p-6 text-center">
                      <Icon name="rule" size={32} className="text-on-surface-variant/40 mb-2 mx-auto" />
                      <p className="font-body text-xs text-on-surface-variant">No rules defined</p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Right: Editor */}
            <div className="col-span-2">
              <div className="bg-surface-container-lowest border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.15)] p-6">
                {/* Rule Name + Actions */}
                <div className="flex items-start justify-between mb-4">
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Rule Name"
                    className="bg-transparent border-0 border-b-2 border-outline focus:border-primary text-on-surface font-headline text-[length:var(--text-title-lg)] p-1 outline-none transition-colors flex-1 mr-4"
                  />
                  <div className="flex gap-2 shrink-0">
                    {selectedId && (
                      <button
                        type="button"
                        onClick={handleDelete}
                        className="border border-outline-variant/15 text-error font-label text-[length:var(--text-label-sm)] uppercase tracking-widest px-4 py-2 hover:bg-error/5 transition-colors"
                      >
                        Delete
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleSave}
                      className="bg-primary text-on-primary font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest px-5 py-2 shadow-brutalist"
                    >
                      Save Rule
                    </button>
                  </div>
                </div>

                <textarea
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Rule description..."
                  className="w-full bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors mb-6 min-h-[60px]"
                />

                {/* Mode Tabs */}
                <div className="flex gap-0 border-b border-outline-variant/15 mb-6">
                  {([
                    { key: "visual" as const, label: "Visual Picker", icon: "tune" },
                    { key: "sql" as const, label: "SQL Editor", icon: "code" },
                    { key: "ai" as const, label: "AI Assistant", icon: "auto_awesome" },
                  ]).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setActiveTab(tab.key)}
                      className={`flex items-center gap-2 px-4 py-2.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors border-b-2 -mb-px ${
                        activeTab === tab.key
                          ? "border-primary text-primary"
                          : "border-transparent text-on-surface-variant hover:text-on-surface"
                      }`}
                    >
                      <Icon name={tab.icon} size={16} /> {tab.label}
                    </button>
                  ))}
                </div>

                {/* Target Entity */}
                <div className="mb-6">
                  <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">
                    Target Entity
                  </label>
                  <select
                    value={form.targetEntity}
                    onChange={(e) => setForm((p) => ({ ...p, targetEntity: e.target.value }))}
                    className="w-full bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
                  >
                    <option value="">Select entity...</option>
                    {MOCK_ENTITIES.map((e) => (
                      <option key={e} value={e}>{e}</option>
                    ))}
                  </select>
                </div>

                {activeTab === "visual" && (
                  <>
                    {/* IF Block */}
                    <div className="mb-6">
                      <div className="flex items-center gap-2 mb-3">
                        <span className="bg-primary text-on-primary px-3 py-1 font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest">
                          IF
                        </span>
                      </div>
                      <div className="bg-surface-container-low border border-outline-variant/15 p-4">
                        <div className="grid grid-cols-3 gap-3 mb-3">
                          <select
                            value={conditionField}
                            onChange={(e) => setConditionField(e.target.value)}
                            className="bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
                          >
                            <option value="">Field...</option>
                            {MOCK_FIELDS.map((f) => (
                              <option key={f} value={f}>{f}</option>
                            ))}
                          </select>
                          <select
                            value={conditionOp}
                            onChange={(e) => setConditionOp(e.target.value)}
                            className="bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
                          >
                            <option value="">Operator...</option>
                            {MOCK_OPERATORS.map((o) => (
                              <option key={o} value={o}>{o}</option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={conditionValue}
                            onChange={(e) => setConditionValue(e.target.value)}
                            placeholder="Value..."
                            className="bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
                          />
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            className="border border-outline-variant/15 text-on-surface-variant font-label text-[10px] uppercase tracking-widest px-3 py-1 hover:bg-surface-container-high transition-colors"
                          >
                            + AND
                          </button>
                          <button
                            type="button"
                            className="border border-outline-variant/15 text-on-surface-variant font-label text-[10px] uppercase tracking-widest px-3 py-1 hover:bg-surface-container-high transition-colors"
                          >
                            + OR
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* THEN Block */}
                    <div>
                      <div className="flex items-center gap-2 mb-3">
                        <span className="bg-tertiary text-on-primary px-3 py-1 font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest">
                          THEN
                        </span>
                      </div>
                      <div className="bg-surface-container-low border border-outline-variant/15 p-4">
                        <div className="grid grid-cols-2 gap-3">
                          <select
                            value={actionType}
                            onChange={(e) => setActionType(e.target.value)}
                            className="bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
                          >
                            <option value="">Action type...</option>
                            {ACTION_TYPES.map((a) => (
                              <option key={a} value={a}>{a}</option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={actionMessage}
                            onChange={(e) => setActionMessage(e.target.value)}
                            placeholder="Message..."
                            className="bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
                          />
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {activeTab === "sql" && (
                  <div>
                    <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-2">
                      SQL Expression
                    </label>
                    <textarea
                      value={form.sqlExpression}
                      onChange={(e) => setForm((p) => ({ ...p, sqlExpression: e.target.value }))}
                      placeholder="-- Write your validation SQL here..."
                      className="w-full bg-[#1e1e2e] text-[#cdd6f4] font-mono text-sm p-4 outline-none min-h-[200px] border border-outline-variant/15"
                    />
                  </div>
                )}

                {activeTab === "ai" && (
                  <div className="bg-surface-container-low border border-outline-variant/15 p-8 text-center">
                    <Icon name="auto_awesome" size={40} className="text-primary mb-3 mx-auto" />
                    <p className="font-body text-sm text-on-surface-variant">
                      AI-assisted rule generation coming soon. Describe your rule in natural language and let AI build the condition.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
