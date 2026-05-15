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
  const wizardStepSaving = useSemanticModelStore((s) => s.wizardStepSaving);
  const wizardStepSaveError = useSemanticModelStore((s) => s.wizardStepSaveError);
  const id = wizardModelId ?? "";

  const setSelected = useSemanticModelStore((s) => s.setSelected);
  const selectedItem = useSemanticModelStore((s) => s.selectedItem);
  const ensureWizardModel = useSemanticModelStore((s) => s.ensureWizardModel);
  const modelRls = useSemanticModelStore((s) => s.modelRls);
  const modelTables = useSemanticModelStore((s) => s.modelTables);
  const addRls = useSemanticModelStore((s) => s.addRls);
  const updateRls = useSemanticModelStore((s) => s.updateRls);
  const removeRls = useSemanticModelStore((s) => s.removeRls);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [rlsForm, setRlsForm] = useState(emptyRlsForm);
  const [editorOpen, setEditorOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"visual" | "sql" | "ai">("visual");
  const [search, setSearch] = useState("");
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
  const filtered = rlsRules.filter((r) =>
    r.name.toLowerCase().includes(search.toLowerCase()),
  );

  const resetForm = useCallback(() => {
    setRlsForm(emptyRlsForm);
    setSelectedId(null);
    setEditorOpen(false);
    setFormErrors({});
  }, []);

  const handleSelect = useCallback((rule: RlsRule) => {
    setSelectedId(rule.id);
    setEditorOpen(true);
    setRlsForm({ name: rule.name, entity: rule.entity, condition: rule.condition, roles: rule.roles });
  }, []);

  const handleAdd = useCallback(() => {
    resetForm();
    setEditorOpen(true);
  }, [resetForm]);

  const handleSave = useCallback(() => {
    const ruleToValidate: RlsRule = { id: selectedId ?? `sm-rls-${Date.now()}`, ...rlsForm };
    const existingNames = rlsRules
      .filter((r) => r.id !== selectedId)
      .map((r) => r.name);
    const result = validateRlsRule(ruleToValidate, existingNames);
    if (!result.valid) {
      setFormErrors(result.errors);
      return;
    }
    setFormErrors({});
    if (selectedId) {
      updateRls(id, selectedId, { ...rlsForm });
    } else {
      addRls(id, ruleToValidate);
    }
    resetForm();
  }, [id, selectedId, rlsForm, rlsRules, addRls, updateRls, resetForm]);

  const handleDelete = useCallback(
    (ruleId: string) => {
      removeRls(id, ruleId);
      if (selectedId === ruleId) resetForm();
    },
    [id, selectedId, removeRls, resetForm],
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

      <div className="flex-1 flex overflow-hidden relative">
        {/* Saving overlay */}
        {wizardStepSaving && (
          <div className="absolute inset-0 bg-surface/50 z-20 flex items-center justify-center">
            <div className="flex items-center gap-2 px-4 py-2 bg-surface-container-lowest border border-outline-variant/30 shadow-brutalist">
              <Icon name="sync" size={16} className="text-primary animate-spin" />
              <span className="font-label text-xs uppercase tracking-widest text-on-surface">Saving security…</span>
            </div>
          </div>
        )}

        {/* ── Left Sidebar ── */}
        <aside className="w-64 border-r border-outline-variant/15 bg-surface-container-lowest flex flex-col overflow-y-auto shrink-0">
          <div className="px-4 pt-2 pb-3 border-b border-outline-variant/15 sticky top-0 bg-surface-container-lowest z-10">
            <h2 className="font-headline text-base font-bold mb-3 text-on-surface">RLS Rules</h2>
            <button
              type="button"
              onClick={handleAdd}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-primary/10 text-primary hover:bg-primary/20 transition-colors border border-primary/20 font-label text-xs uppercase tracking-wider"
            >
              <Icon name="add" size={16} /> Add RLS Rule
            </button>
          </div>
          <div className="p-4">
            <div className="relative mb-4">
              <Icon name="search" size={16} className="absolute left-2 top-1/2 -translate-y-1/2 text-on-surface-variant" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter rules..."
                className="w-full bg-surface-container-low border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm pl-8 pr-2 py-2 outline-none transition-colors"
              />
            </div>
            <div className="flex flex-col gap-2 max-h-[calc(100vh-340px)] overflow-y-auto">
              {filtered.map((rule) => (
                <div
                  key={rule.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleSelect(rule)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") handleSelect(rule); }}
                  className={`w-full text-left p-3 transition-colors group cursor-pointer ${
                    selectedId === rule.id
                      ? "border-l-4 border-primary bg-surface-container-high"
                      : "border border-outline-variant/15 border-l-4 border-l-transparent hover:bg-surface-container-low"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-label font-bold text-sm text-on-surface block truncate flex-1">{rule.name}</span>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); handleDelete(rule.id); }}
                      className="opacity-0 group-hover:opacity-100 p-0.5 text-on-surface-variant hover:text-error transition-all"
                    >
                      <Icon name="delete" size={14} />
                    </button>
                  </div>
                  <span className="font-label text-xs uppercase tracking-widest text-on-surface-variant">
                    {rule.entity}{rule.roles ? ` · ${rule.roles}` : ""}
                  </span>
                </div>
              ))}
              {filtered.length === 0 && (
                <div className="p-6 text-center">
                  <Icon name="shield" size={32} className="text-on-surface-variant/40 mb-2 mx-auto" />
                  <p className="font-body text-xs text-on-surface-variant">
                    {search ? "No matching rules" : "No RLS rules defined"}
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
                  onClick={handleAdd}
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

                {/* Tab bar */}
                <div className="flex items-center border-b border-outline-variant/15 px-4">
                  <div className="flex items-center gap-2 flex-1 py-3">
                    <Icon name="filter_alt" size={18} className="text-primary" />
                    <h3 className="font-label text-sm uppercase tracking-widest font-bold text-on-surface">
                      {selectedId ? "Edit RLS Rule" : "New RLS Rule"}
                    </h3>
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

                {/* Rule name row — always visible */}
                <div className="flex items-center gap-4 px-6 pt-5 pb-4 border-b border-outline-variant/15">
                  <div className="w-10 h-10 flex items-center justify-center bg-primary/10 text-primary shrink-0">
                    <Icon name="filter_alt" size={22} />
                  </div>
                  <div className="flex-1">
                    <input
                      type="text"
                      value={rlsForm.name}
                      onChange={(e) => { setRlsForm((p) => ({ ...p, name: e.target.value })); setFormErrors((prev) => { const { name, ...rest } = prev; return rest; }); }}
                      placeholder="Rule Name"
                      className={`bg-transparent border-0 border-b-2 ${formErrors.name ? "border-error" : "border-outline focus:border-primary"} text-on-surface font-headline text-2xl font-bold p-1 outline-none transition-colors w-full`}
                    />
                    {formErrors.name && <p className="font-body text-xs text-error mt-1">{formErrors.name}</p>}
                  </div>
                  {rlsForm.entity && (
                    <span className="bg-surface-container-high px-2 py-1 font-label text-[10px] uppercase tracking-widest text-on-surface-variant shrink-0">{rlsForm.entity}</span>
                  )}
                </div>

                {/* Visual tab */}
                {activeTab === "visual" && (
                  <div className="px-6 py-5">
                    <div className="flex items-start gap-4 bg-surface p-3 mb-4">
                      <div className="flex-1">
                        <label className="font-label text-xs uppercase tracking-widest text-on-surface-variant block mb-1">Entity</label>
                        <select value={rlsForm.entity}
                          onChange={(e) => { setRlsForm((p) => ({ ...p, entity: e.target.value })); setFormErrors((prev) => { const { entity, ...rest } = prev; return rest; }); }}
                          className={`w-full appearance-none bg-surface-container-low border-b-2 ${formErrors.entity ? "border-error" : "border-outline focus:border-primary"} text-on-surface font-body text-sm p-2 outline-none transition-colors`}>
                          <option value="">Select entity...</option>
                          {entityNames.map((e) => <option key={e} value={e}>{e}</option>)}
                        </select>
                        {formErrors.entity && <p className="font-body text-xs text-error mt-1">{formErrors.entity}</p>}
                      </div>
                      <div className="flex-1">
                        <label className="font-label text-xs uppercase tracking-widest text-on-surface-variant block mb-1">Roles (comma-separated)</label>
                        <input type="text" value={rlsForm.roles}
                          onChange={(e) => { setRlsForm((p) => ({ ...p, roles: e.target.value })); setFormErrors((prev) => { const { roles, ...rest } = prev; return rest; }); }}
                          className={`w-full appearance-none bg-surface-container-low border-b-2 ${formErrors.roles ? "border-error" : "border-outline focus:border-primary"} text-on-surface font-body text-sm p-2 outline-none transition-colors`}
                          placeholder="e.g. Analyst, Viewer" />
                        {formErrors.roles && <p className="font-body text-xs text-error mt-1">{formErrors.roles}</p>}
                      </div>
                    </div>
                    <div>
                      <label className="font-label text-xs uppercase tracking-widest text-on-surface-variant block mb-1">SQL Condition</label>
                      <textarea value={rlsForm.condition}
                        onChange={(e) => { setRlsForm((p) => ({ ...p, condition: e.target.value })); setFormErrors((prev) => { const { condition, ...rest } = prev; return rest; }); }}
                        className={`w-full bg-surface-container-low font-mono text-sm p-3 border-b-2 ${formErrors.condition ? "border-error" : "border-outline focus:border-primary"} text-on-surface outline-none transition-colors min-h-[80px] resize-none`}
                        placeholder="e.g. region = CURRENT_USER_REGION()" />
                      {formErrors.condition && <p className="font-body text-xs text-error mt-1">{formErrors.condition}</p>}
                    </div>
                  </div>
                )}

                {/* SQL tab */}
                {activeTab === "sql" && (
                  <div className="relative">
                    <div className="flex">
                      <div className="bg-[#252526] text-[#858585] text-right select-none py-4 px-3 font-mono text-sm leading-6 shrink-0">
                        {[1,2,3,4,5,6,7,8,9,10].map((n) => <div key={n}>{n}</div>)}
                      </div>
                      <textarea value={rlsForm.condition}
                        onChange={(e) => { setRlsForm((p) => ({ ...p, condition: e.target.value })); setFormErrors((prev) => { const { condition, ...rest } = prev; return rest; }); }}
                        placeholder={"-- e.g.\nregion = CURRENT_USER_REGION()\n-- OR\nuser_id = SESSION_USER_ID()"}
                        className={`flex-1 bg-[#1E1E1E] text-[#cdd6f4] font-mono text-sm p-4 outline-none min-h-[380px] border-0 resize-none leading-6 ${formErrors.condition ? "ring-1 ring-error" : ""}`}
                        spellCheck={false} />
                    </div>
                    {formErrors.condition && <p className="font-body text-xs text-error px-4 py-1 bg-error/5">{formErrors.condition}</p>}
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
                      <p className="font-body text-sm text-on-surface-variant">Describe the security rule in plain English and let AI generate the SQL condition.</p>
                      <textarea placeholder="e.g. Only show rows where the region matches the current user's region..."
                        className="w-full bg-surface-container-lowest border-b-2 border-outline focus:border-primary font-body text-sm p-3 outline-none min-h-[120px] resize-none transition-colors" />
                      <button type="button" className="self-start flex items-center gap-2 px-4 py-2 bg-primary text-on-primary font-label text-xs uppercase tracking-wider">
                        <Icon name="auto_awesome" size={14} /> Generate
                      </button>
                    </div>
                  </div>
                )}

                {/* Bottom actions */}
                <div className="flex justify-end gap-4 px-6 py-4 border-t border-outline-variant/15">
                  <button type="button" onClick={resetForm}
                    className="px-6 py-2 border border-outline-variant bg-transparent text-on-surface font-label text-sm uppercase tracking-wider hover:bg-surface-container-low transition-colors">
                    Cancel
                  </button>
                  <button type="button" onClick={handleSave}
                    className="px-8 py-2 bg-primary text-on-primary font-label text-sm uppercase tracking-wider shadow-[4px_4px_0px_0px_rgba(196,197,216,0.4)] hover:shadow-none hover:translate-x-1 hover:translate-y-1 active:translate-x-1 active:translate-y-1 transition-all">
                    {selectedId ? "Update Rule" : "Save Rule"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
