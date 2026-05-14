"use client";

import { useEffect, useState, useCallback } from "react";
import { Icon } from "@/components/ui/icon";
import {
  useSemanticModelStore,
  type ValidationRule,
  type RuleStatus,
} from "@/stores/semantic-model-store";
import { SemanticWizardStepper } from "@/components/semantic-architect/semantic-wizard-stepper";
import { RULE_STATUS_BADGE, MOCK_OPERATORS, ACTION_TYPES } from "@/lib/semantic-architect/constants";
import { validateRule } from "@/lib/semantic-architect/validators";

const statusBadge = RULE_STATUS_BADGE;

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
  const wizardModelId = useSemanticModelStore((s) => s.wizardModelId);
  const wizardActive = useSemanticModelStore((s) => s.wizardActive);
  const wizardModelName = useSemanticModelStore((s) => s.wizardModelName);
  const id = wizardModelId ?? "";

  const data = useSemanticModelStore((s) => s.data);
  const setSelected = useSemanticModelStore((s) => s.setSelected);
  const selectedItem = useSemanticModelStore((s) => s.selectedItem);
  const ensureWizardModel = useSemanticModelStore((s) => s.ensureWizardModel);
  const modelRules = useSemanticModelStore((s) => s.modelRules);
  const modelTables = useSemanticModelStore((s) => s.modelTables);
  const addRule = useSemanticModelStore((s) => s.addRule);
  const updateRule = useSemanticModelStore((s) => s.updateRule);
  const removeRule = useSemanticModelStore((s) => s.removeRule);
  const wizardStepSaving = useSemanticModelStore((s) => s.wizardStepSaving);
  const wizardStepSaveError = useSemanticModelStore((s) => s.wizardStepSaveError);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [editorOpen, setEditorOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"visual" | "sql" | "ai">("visual");
  const [conditionField, setConditionField] = useState("");
  const [conditionOp, setConditionOp] = useState("");
  const [conditionValue, setConditionValue] = useState("");
  const [actionType, setActionType] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!wizardActive || !id) return;
    ensureWizardModel();
    const model = useSemanticModelStore.getState().data.find((m) => m.id === id);
    if (model) setSelected(model);
  }, [id, wizardActive, ensureWizardModel, setSelected]);

  const model = selectedItem;
  const rules: ValidationRule[] = modelRules[id] ?? [];
  const tables = modelTables[id] ?? [];
  const entityNames = tables.map((t) => t.name);
  const entityFields = (entity: string) => {
    const t = tables.find((t) => t.name === entity);
    return t?.columns && t.columns.length > 0 ? t.columns : [];
  };

  const resetForm = useCallback(() => {
    setForm(emptyForm);
    setSelectedId(null);
    setConditionField("");
    setConditionOp("");
    setConditionValue("");
    setActionType("");
    setActionMessage("");
    setFormErrors({});
  }, []);

  const handleSelect = useCallback((rule: ValidationRule) => {
    setSelectedId(rule.id);
    setEditorOpen(true);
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
    const condition = conditionField && conditionOp
      ? `${conditionField} ${conditionOp} ${conditionValue}`
      : form.condition;
    const action = actionType
      ? `${actionType}: ${actionMessage}`
      : form.action;
    const payload = { ...form, condition, action };

    // Build a full ValidationRule object for validation
    const ruleToValidate: ValidationRule = {
      id: selectedId ?? `sm-rule-${Date.now()}`,
      ...payload,
    };

    const result = validateRule(ruleToValidate);
    if (!result.valid) {
      setFormErrors(result.errors);
      return;
    }

    setFormErrors({});

    if (selectedId) {
      updateRule(id, selectedId, payload);
    } else {
      addRule(id, ruleToValidate);
    }
    resetForm();
    setEditorOpen(false);
  }, [id, selectedId, form, conditionField, conditionOp, conditionValue, actionType, actionMessage, addRule, updateRule, resetForm]);

  const handleDelete = useCallback(() => {
    if (!selectedId) return;
    removeRule(id, selectedId);
    resetForm();
    setEditorOpen(false);
  }, [id, selectedId, removeRule, resetForm]);

  if (!model) return <div className="p-8 text-on-surface-variant">Loading...</div>;

  return (
    <div className="flex flex-col h-[calc(100vh-var(--topbar-height))] overflow-hidden -mx-[var(--content-padding)] -mb-[var(--content-padding)]">
      <div className="shrink-0">
        <SemanticWizardStepper currentStep={4} />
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

      {/* Saving overlay */}
      {wizardStepSaving && (
        <div className="px-8 py-2 bg-primary/5 border-b border-primary/20 flex items-center gap-2">
          <Icon name="sync" size={16} className="text-primary animate-spin shrink-0" />
          <p className="font-body text-sm text-primary">Saving rules…</p>
        </div>
      )}
      <div className="flex-1 flex overflow-hidden">
        {/* Left: Rule List */}
        <aside className="w-64 border-r border-outline-variant/15 bg-surface-container-lowest flex flex-col overflow-y-auto shrink-0">
          <div className="px-4 pt-2 pb-3 border-b border-outline-variant/15 sticky top-0 bg-surface-container-lowest z-10">
            <h2 className="font-headline text-base font-bold mb-3 text-on-surface">Active Rules</h2>
            <button
              type="button"
              onClick={() => { resetForm(); setEditorOpen(true); }}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-primary/10 text-primary hover:bg-primary/20 transition-colors border border-primary/20 font-label text-xs uppercase tracking-wider"
            >
              <Icon name="add" size={16} /> New Rule
            </button>
          </div>
          <div className="p-4 flex flex-col gap-2">
            <div className="flex items-center justify-between mb-2">
              <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                Rules
              </span>
              <button type="button" className="text-on-surface-variant hover:text-primary p-1 transition-colors">
                <Icon name="filter_list" size={18} />
              </button>
            </div>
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
        </aside>

        {/* Right: Editor */}
        <div className="flex-1 overflow-y-auto">
          {!editorOpen ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center max-w-sm px-6">
                <div className="w-16 h-16 bg-surface-container-low border border-outline-variant/15 flex items-center justify-center mx-auto mb-5">
                  <Icon name="rule" size={30} className="text-on-surface-variant/30" />
                </div>
                {rules.length === 0 ? (
                  <>
                    <h3 className="font-headline text-xl font-bold text-on-surface mb-2">No rules yet</h3>
                    <p className="font-body text-sm text-on-surface-variant mb-6">
                      Define validation rules to enforce data quality and business logic on your semantic model.
                    </p>
                  </>
                ) : (
                  <>
                    <h3 className="font-headline text-xl font-bold text-on-surface mb-2">Rule saved</h3>
                    <p className="font-body text-sm text-on-surface-variant mb-6">
                      Select a rule from the sidebar to edit it, or create a new one.
                    </p>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => { resetForm(); setEditorOpen(true); }}
                  className="px-6 py-3 bg-primary text-on-primary font-label text-sm uppercase tracking-wider shadow-[3px_3px_0px_0px_rgba(196,197,216,0.4)] hover:shadow-none hover:translate-x-0.5 hover:translate-y-0.5 transition-all"
                >
                  + New Rule
                </button>
              </div>
            </div>
          ) : (
          <div className="p-[5px] w-full flex flex-col gap-3">
            <div className="bg-surface-container-lowest border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.15)]">
              {/* Tab bar — top right */}
              <div className="flex items-center justify-end border-b border-outline-variant/15 px-4">
                {([
                  { key: "visual" as const, label: "Visual Picker", icon: "tune" },
                  { key: "sql" as const, label: "SQL Editor", icon: "code" },
                  { key: "ai" as const, label: "AI Assistant", icon: "auto_awesome" },
                ]).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`flex items-center gap-1.5 px-4 py-3 font-label text-[10px] uppercase tracking-widest border-b-2 -mb-px transition-colors ${
                      activeTab === tab.key
                        ? "border-primary text-primary"
                        : "border-transparent text-on-surface-variant hover:text-on-surface"
                    }`}
                  >
                    <Icon name={tab.icon} size={14} /> {tab.label}
                  </button>
                ))}
              </div>

              {/* Card body */}
              <div className="p-6">
              {/* Rule Name */}
              <div className="flex items-start justify-between mb-4">
                <div className="flex-1">
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => { setForm((p) => ({ ...p, name: e.target.value })); setFormErrors((prev) => { const { name, ...rest } = prev; return rest; }); }}
                    placeholder="Rule Name"
                    className={`bg-transparent border-0 border-b-2 ${formErrors.name ? "border-error" : "border-outline"} focus:border-primary text-on-surface font-headline text-[length:var(--text-title-lg)] p-1 outline-none transition-colors w-full`}
                  />
                  {formErrors.name && (
                    <p className="text-error font-body text-xs mt-1">{formErrors.name}</p>
                  )}
                </div>
              </div>

                <textarea
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Rule description..."
                  className="w-full bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors mb-6 min-h-[60px]"
                />

                {/* Target Entity */}
                <div className="mb-6">
                  <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">
                    Target Entity
                  </label>
                  <select
                    value={form.targetEntity}
                    onChange={(e) => { setForm((p) => ({ ...p, targetEntity: e.target.value })); setFormErrors((prev) => { const { targetEntity, ...rest } = prev; return rest; }); }}
                    className={`w-full bg-surface-container-low border-0 border-b-2 ${formErrors.targetEntity ? "border-error" : "border-outline"} focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors`}
                  >
                    <option value="">Select entity...</option>
                    {entityNames.map((e) => (
                      <option key={e} value={e}>{e}</option>
                    ))}
                  </select>
                  {formErrors.targetEntity && (
                    <p className="text-error font-body text-xs mt-1">{formErrors.targetEntity}</p>
                  )}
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
                            onChange={(e) => { setConditionField(e.target.value); setFormErrors((prev) => { const { condition, ...rest } = prev; return rest; }); }}
                            className="bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
                          >
                            <option value="">Field...</option>
                            {entityFields(form.targetEntity).map((f) => (
                              <option key={f} value={f}>{f}</option>
                            ))}
                          </select>
                          <select
                            value={conditionOp}
                            onChange={(e) => { setConditionOp(e.target.value); setFormErrors((prev) => { const { condition, ...rest } = prev; return rest; }); }}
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
                      {formErrors.condition && (
                        <p className="text-error font-body text-xs mt-1">{formErrors.condition}</p>
                      )}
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
                            onChange={(e) => { setActionType(e.target.value); setFormErrors((prev) => { const { action, ...rest } = prev; return rest; }); }}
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
                      {formErrors.action && (
                        <p className="text-error font-body text-xs mt-1">{formErrors.action}</p>
                      )}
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
                      onChange={(e) => { setForm((p) => ({ ...p, sqlExpression: e.target.value })); setFormErrors((prev) => { const { sqlExpression, condition, ...rest } = prev; return rest; }); }}
                      placeholder="-- Write your validation SQL here..."
                      className={`w-full bg-[#1e1e2e] text-[#cdd6f4] font-mono text-sm p-4 outline-none min-h-[200px] border ${formErrors.sqlExpression || formErrors.condition ? "border-error" : "border-outline-variant/15"}`}
                    />
                    {(formErrors.sqlExpression || formErrors.condition) && (
                      <p className="text-error font-body text-xs mt-1">{formErrors.sqlExpression || formErrors.condition}</p>
                    )}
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
              
              {/* Bottom Actions */}
              <div className="flex justify-end gap-4 pt-6 border-t border-outline-variant/15 mt-6">
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-6 py-2 border border-outline-variant bg-transparent text-on-surface font-label text-sm uppercase tracking-wider hover:bg-surface-container-low transition-colors"
                >
                  Cancel
                </button>
                {selectedId && (
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="px-6 py-2 border border-outline-variant text-error font-label text-sm uppercase tracking-wider hover:bg-error/5 transition-colors"
                  >
                    Delete
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSave}
                  className="px-8 py-2 bg-primary text-on-primary font-label text-sm uppercase tracking-wider shadow-[4px_4px_0px_0px_rgba(196,197,216,0.4)] hover:shadow-none hover:translate-x-1 hover:translate-y-1 active:translate-x-1 active:translate-y-1 transition-all"
                >
                  Save Rule
                </button>
              </div>
              </div>{/* close p-6 body */}
            </div>{/* close card */}
          </div>
          )}
        </div>
      </div>
    </div>
  );
}
