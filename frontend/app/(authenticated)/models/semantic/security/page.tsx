"use client";

import { useEffect, useState, useCallback } from "react";
import { Icon } from "@/components/ui/icon";
import {
  useSemanticModelStore,
  type RlsRule,
} from "@/stores/semantic-model-store";
import { SemanticWizardStepper } from "@/components/semantic-architect/semantic-wizard-stepper";
import { validateRlsRule } from "@/lib/semantic-architect/validators";

const emptyRlsForm = { name: "", entity: "", condition: "", roles: "" };

export default function SemanticWizardSecurityPage() {
  const wizardModelId = useSemanticModelStore((s) => s.wizardModelId);
  const wizardActive = useSemanticModelStore((s) => s.wizardActive);
  const wizardModelName = useSemanticModelStore((s) => s.wizardModelName);
  const wizardStepSaving = useSemanticModelStore((s) => s.wizardStepSaving);
  const wizardStepSaveError = useSemanticModelStore((s) => s.wizardStepSaveError);
  const id = wizardModelId ?? "";

  const data = useSemanticModelStore((s) => s.data);
  const setSelected = useSemanticModelStore((s) => s.setSelected);
  const selectedItem = useSemanticModelStore((s) => s.selectedItem);
  const ensureWizardModel = useSemanticModelStore((s) => s.ensureWizardModel);
  const modelRls = useSemanticModelStore((s) => s.modelRls);
  const modelTables = useSemanticModelStore((s) => s.modelTables);
  const addRls = useSemanticModelStore((s) => s.addRls);
  const updateRls = useSemanticModelStore((s) => s.updateRls);
  const removeRls = useSemanticModelStore((s) => s.removeRls);
  const [rlsForm, setRlsForm] = useState(emptyRlsForm);
  const [editingRlsId, setEditingRlsId] = useState<string | null>(null);
  const [showRlsForm, setShowRlsForm] = useState(false);
  const [activeTab, setActiveTab] = useState<"visual" | "sql" | "ai">("visual");
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!wizardActive || !id) return;
    ensureWizardModel();
    const model = useSemanticModelStore.getState().data.find((m) => m.id === id);
    if (model) setSelected(model);
  }, [id, wizardActive, ensureWizardModel, setSelected]);

  const model = selectedItem;
  const rlsRules: RlsRule[] = modelRls[id] ?? [];
  const tables = modelTables[id] ?? [];
  const entityNames = tables.map((t) => t.name);

  /* ── RLS handlers ── */
  const resetRlsForm = useCallback(() => {
    setRlsForm(emptyRlsForm);
    setEditingRlsId(null);
    setShowRlsForm(false);
    setFormErrors({});
  }, []);

  const handleEditRls = useCallback((rule: RlsRule) => {
    setEditingRlsId(rule.id);
    setRlsForm({ name: rule.name, entity: rule.entity, condition: rule.condition, roles: rule.roles });
    setShowRlsForm(true);
  }, []);

  const handleSaveRls = useCallback(() => {
    const ruleToValidate: RlsRule = { id: editingRlsId ?? `sm-rls-${Date.now()}`, ...rlsForm };
    const existingNames = rlsRules
      .filter((r) => r.id !== editingRlsId)
      .map((r) => r.name);
    const result = validateRlsRule(ruleToValidate, existingNames);
    if (!result.valid) {
      setFormErrors(result.errors);
      return;
    }
    setFormErrors({});
    if (editingRlsId) {
      updateRls(id, editingRlsId, { ...rlsForm });
    } else {
      addRls(id, ruleToValidate);
    }
    resetRlsForm();
  }, [id, editingRlsId, rlsForm, rlsRules, addRls, updateRls, resetRlsForm]);

  const handleDeleteRls = useCallback(
    (ruleId: string) => {
      removeRls(id, ruleId);
      if (editingRlsId === ruleId) resetRlsForm();
    },
    [id, editingRlsId, removeRls, resetRlsForm],
  );


  if (!model) return <div className="p-8 text-on-surface-variant">Loading...</div>;

  return (
    <div className="flex flex-col h-[calc(100vh-var(--topbar-height))] overflow-hidden -mx-[var(--content-padding)] -mb-[var(--content-padding)]">
      <div className="shrink-0">
        <SemanticWizardStepper currentStep={6} />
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
          <p className="font-label text-sm text-primary">Saving security configuration…</p>
        </div>
      )}

      <div className="flex-1 flex overflow-hidden">
        <aside className="w-64 border-r border-outline-variant/15 bg-surface-container-lowest flex flex-col overflow-y-auto shrink-0">
          <div className="px-4 pt-2 pb-3 border-b border-outline-variant/15 sticky top-0 bg-surface-container-lowest z-10">
            <h2 className="font-headline text-base font-bold mb-3 text-on-surface">Security</h2>
            <button
              type="button"
              onClick={() => { resetRlsForm(); setShowRlsForm(true); }}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-primary/10 text-primary hover:bg-primary/20 transition-colors border border-primary/20 font-label text-xs uppercase tracking-wider"
            >
              <Icon name="add" size={16} /> Add RLS Rule
            </button>
          </div>
        </aside>

        <div className="flex-1 overflow-y-auto">
          {!showRlsForm ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center max-w-sm px-6">
                <div className="w-16 h-16 bg-surface-container-low border border-outline-variant/15 flex items-center justify-center mx-auto mb-5">
                  <Icon name="shield" size={30} className="text-on-surface-variant/30" />
                </div>
                {rlsRules.length === 0 ? (
                  <>
                    <h3 className="font-headline text-xl font-bold text-on-surface mb-2">No security rules yet</h3>
                    <p className="font-body text-sm text-on-surface-variant mb-6">
                      Add row-level security rules to control which data each user or role can access.
                    </p>
                  </>
                ) : (
                  <>
                    <h3 className="font-headline text-xl font-bold text-on-surface mb-2">Rule saved</h3>
                    <p className="font-body text-sm text-on-surface-variant mb-6">
                      Select a rule from the sidebar to edit it, or add a new one.
                    </p>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => { resetRlsForm(); setShowRlsForm(true); }}
                  className="px-6 py-3 bg-primary text-on-primary font-label text-sm uppercase tracking-wider shadow-[3px_3px_0px_0px_rgba(196,197,216,0.4)] hover:shadow-none hover:translate-x-0.5 hover:translate-y-0.5 transition-all"
                >
                  + Add RLS Rule
                </button>
              </div>
            </div>
          ) : (
          <div className="p-[5px] w-full flex flex-col gap-3">
            {/* RLS Editor Card */}
            <div className="bg-surface-container-lowest border border-outline-variant/15 shadow-[8px_8px_0px_0px_rgba(196,197,216,0.4)]">

              {/* Tab bar — top right */}
              <div className="flex items-center border-b border-outline-variant/15 px-4">
                <div className="flex items-center gap-2 flex-1 py-3">
                  <Icon name="filter_alt" size={18} className="text-primary" />
                  <h3 className="font-label text-sm uppercase tracking-widest font-bold text-on-surface">Row-Level Security</h3>
                </div>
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

              <div className="p-4 flex flex-col gap-3">
                {showRlsForm && (
                  <div className="border border-outline-variant/15">
                    <div className="px-4 py-2 bg-surface-container-low border-b border-outline-variant/15">
                      <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
                        {editingRlsId ? "Edit RLS Rule" : "New RLS Rule"}
                      </span>
                    </div>

                    {/* Visual tab content */}
                    {activeTab === "visual" && (
                      <div className="p-4">
                        <div className="grid grid-cols-2 gap-3 mb-3">
                          <div>
                            <label className="font-label text-xs uppercase tracking-widest text-on-surface-variant block mb-1">Rule Name</label>
                            <input type="text" value={rlsForm.name}
                              onChange={(e) => setRlsForm((p) => ({ ...p, name: e.target.value }))}
                              className={`w-full appearance-none bg-surface-container-lowest border-b-2 ${formErrors.name ? "border-error" : "border-outline"} focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors`}
                              placeholder="e.g. Region Filter" />
                            {formErrors.name && (
                              <p className="text-error font-body text-xs mt-1">{formErrors.name}</p>
                            )}
                          </div>
                          <div>
                            <label className="font-label text-xs uppercase tracking-widest text-on-surface-variant block mb-1">Entity</label>
                            <select value={rlsForm.entity}
                              onChange={(e) => setRlsForm((p) => ({ ...p, entity: e.target.value }))}
                              className={`w-full appearance-none bg-surface-container-lowest border-b-2 ${formErrors.entity ? "border-error" : "border-outline"} focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors`}>
                              <option value="">Select entity...</option>
                              {entityNames.map((e) => <option key={e} value={e}>{e}</option>)}
                            </select>
                            {formErrors.entity && (
                              <p className="text-error font-body text-xs mt-1">{formErrors.entity}</p>
                            )}
                          </div>
                        </div>
                        <div className="mb-3">
                          <label className="font-label text-xs uppercase tracking-widest text-on-surface-variant block mb-1">SQL Condition</label>
                          <textarea value={rlsForm.condition}
                            onChange={(e) => setRlsForm((p) => ({ ...p, condition: e.target.value }))}
                            className={`w-full bg-surface-container-lowest font-mono text-sm p-2 border-b-2 ${formErrors.condition ? "border-error" : "border-outline"} focus:border-primary text-on-surface outline-none transition-colors min-h-[60px]`}
                            placeholder="e.g. region = CURRENT_USER_REGION()" />
                          {formErrors.condition && (
                            <p className="text-error font-body text-xs mt-1">{formErrors.condition}</p>
                          )}
                        </div>
                        <div className="mb-4">
                          <label className="font-label text-xs uppercase tracking-widest text-on-surface-variant block mb-1">Roles (comma-separated)</label>
                          <input type="text" value={rlsForm.roles}
                            onChange={(e) => setRlsForm((p) => ({ ...p, roles: e.target.value }))}
                            className={`w-full appearance-none bg-surface-container-lowest border-b-2 ${formErrors.roles ? "border-error" : "border-outline"} focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors`}
                            placeholder="e.g. Analyst, Viewer" />
                          {formErrors.roles && (
                            <p className="text-error font-body text-xs mt-1">{formErrors.roles}</p>
                          )}
                        </div>
                      </div>
                    )}

                    {/* SQL tab: full-size condition editor */}
                    {activeTab === "sql" && (
                      <div className="p-4">
                        <label className="font-label text-xs uppercase tracking-widest text-on-surface-variant block mb-2">SQL Condition</label>
                        <div className="flex">
                          <div className="bg-[#252526] text-[#858585] text-right select-none py-3 px-3 font-mono text-sm leading-6 shrink-0">
                            {[1,2,3,4,5,6,7,8].map((n) => <div key={n}>{n}</div>)}
                          </div>
                          <textarea value={rlsForm.condition}
                            onChange={(e) => setRlsForm((p) => ({ ...p, condition: e.target.value }))}
                            placeholder={"-- e.g.\nregion = CURRENT_USER_REGION()\n-- OR\nuser_id = SESSION_USER_ID()"}
                            className="flex-1 bg-[#1E1E1E] text-[#cdd6f4] font-mono text-sm p-3 outline-none min-h-[200px] border-0 resize-none leading-6"
                            spellCheck={false} />
                        </div>
                      </div>
                    )}

                    {/* AI tab */}
                    {activeTab === "ai" && (
                      <div className="p-4">
                        <div className="flex flex-col gap-4">
                          <div className="flex items-center gap-2">
                            <Icon name="auto_awesome" size={16} className="text-primary" />
                            <span className="font-label text-sm uppercase tracking-widest text-on-surface">AI Assistant</span>
                          </div>
                          <p className="font-body text-sm text-on-surface-variant">Describe the security rule in plain English and let AI generate the SQL condition.</p>
                          <textarea placeholder="e.g. Only show rows where the region matches the current user's region..."
                            className="w-full bg-surface-container-lowest border-b-2 border-outline focus:border-primary font-body text-sm p-3 outline-none min-h-[100px] resize-none transition-colors" />
                          <button type="button" className="self-start flex items-center gap-2 px-4 py-2 bg-primary text-on-primary font-label text-xs uppercase tracking-wider">
                            <Icon name="auto_awesome" size={14} /> Generate
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="flex gap-2 px-4 pb-4">
                      <button type="button" onClick={handleSaveRls} className="bg-primary text-on-primary font-label text-sm uppercase tracking-widest font-bold px-5 py-2 shadow-[2px_2px_0px_0px_rgba(196,197,216,0.3)]">
                        {editingRlsId ? "Update" : "Save"} Rule
                      </button>
                      <button type="button" onClick={resetRlsForm} className="border border-outline-variant/15 text-on-surface font-label text-sm uppercase tracking-widest px-4 py-2 hover:bg-surface-container-low transition-colors">
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {/* RLS rule cards */}
                {rlsRules.map((rule) => (
                  <div key={rule.id} className="p-4 border border-outline-variant/15 bg-surface-container-lowest hover:border-outline-variant/40 transition-colors">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-3">
                        <span className="bg-surface-container-high px-2 py-0.5 font-label text-[10px] uppercase tracking-widest font-bold text-on-surface">
                          {rule.name}
                        </span>
                        <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
                          Applied to: {rule.entity}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button type="button" onClick={() => handleEditRls(rule)} className="text-on-surface-variant hover:text-primary p-1 transition-colors">
                          <Icon name="edit" size={16} />
                        </button>
                        <button type="button" onClick={() => handleDeleteRls(rule.id)} className="text-on-surface-variant hover:text-error p-1 transition-colors">
                          <Icon name="delete" size={16} />
                        </button>
                      </div>
                    </div>
                    <div className="bg-surface-container-low border-l-2 border-primary p-3 mb-2">
                      <code className="font-mono text-xs text-on-surface">{rule.condition}</code>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Icon name="group" size={14} className="text-on-surface-variant" />
                      <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
                        {rule.roles}
                      </span>
                    </div>
                  </div>
                ))}
                {rlsRules.length === 0 && !showRlsForm && (
                  <div className="border-2 border-dashed border-outline-variant/30 p-8 text-center">
                    <Icon name="filter_alt" size={32} className="text-on-surface-variant/40 mb-2 mx-auto" />
                    <p className="font-body text-xs text-on-surface-variant">No RLS rules defined</p>
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-4 pt-6 border-t border-outline-variant/15">
              <button
                type="button"
                className="px-6 py-2 border border-outline-variant bg-transparent text-on-surface font-label text-sm uppercase tracking-wider hover:bg-surface-container-low transition-colors"
              >
                Discard Changes
              </button>
              <button
                type="button"
                className="px-8 py-2 bg-primary text-on-primary font-label text-sm uppercase tracking-wider shadow-[4px_4px_0px_0px_rgba(196,197,216,0.4)] hover:shadow-none hover:translate-x-1 hover:translate-y-1 active:translate-x-1 active:translate-y-1 transition-all"
              >
                Save &amp; Apply
              </button>
            </div>
          </div>
          )}
        </div>
      </div>
    </div>
    
  );
}
