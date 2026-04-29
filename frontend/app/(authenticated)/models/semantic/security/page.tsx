"use client";

import { useEffect, useState, useCallback } from "react";
import { Icon } from "@/components/ui/icon";
import {
  useSemanticModelStore,
  type RlsRule,
} from "@/stores/semantic-model-store";
import { SemanticWizardStepper } from "@/components/semantic-architect/semantic-wizard-stepper";
import { MOCK_ROLES } from "@/lib/semantic-architect/constants";
import { FALLBACK_ENTITIES } from "@/lib/semantic-architect/mock-data/wizard-pages";

const emptyRlsForm = { name: "", entity: "", condition: "", roles: "" };

export default function SemanticWizardSecurityPage() {
  const wizardModelId = useSemanticModelStore((s) => s.wizardModelId);
  const wizardActive = useSemanticModelStore((s) => s.wizardActive);
  const wizardModelName = useSemanticModelStore((s) => s.wizardModelName);
  const id = wizardModelId ?? "";

  const data = useSemanticModelStore((s) => s.data);
  const setSelected = useSemanticModelStore((s) => s.setSelected);
  const selectedItem = useSemanticModelStore((s) => s.selectedItem);
  const create = useSemanticModelStore((s) => s.create);
  const modelRls = useSemanticModelStore((s) => s.modelRls);
  const modelTables = useSemanticModelStore((s) => s.modelTables);
  const addRls = useSemanticModelStore((s) => s.addRls);
  const updateRls = useSemanticModelStore((s) => s.updateRls);
  const removeRls = useSemanticModelStore((s) => s.removeRls);
  const [rlsForm, setRlsForm] = useState(emptyRlsForm);
  const [editingRlsId, setEditingRlsId] = useState<string | null>(null);
  const [showRlsForm, setShowRlsForm] = useState(false);

  const [selectedRole, setSelectedRole] = useState("");
  const [entityAccess, setEntityAccess] = useState<Record<string, boolean>>({});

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
  const rlsRules: RlsRule[] = modelRls[id] ?? [];
  const tables = modelTables[id] ?? [];
  const entityNames = tables.length > 0 ? tables.map((t) => t.name) : FALLBACK_ENTITIES;

  /* ── RLS handlers ── */
  const resetRlsForm = useCallback(() => {
    setRlsForm(emptyRlsForm);
    setEditingRlsId(null);
    setShowRlsForm(false);
  }, []);

  const handleEditRls = useCallback((rule: RlsRule) => {
    setEditingRlsId(rule.id);
    setRlsForm({ name: rule.name, entity: rule.entity, condition: rule.condition, roles: rule.roles });
    setShowRlsForm(true);
  }, []);

  const handleSaveRls = useCallback(() => {
    if (!rlsForm.name.trim()) return;
    if (editingRlsId) {
      updateRls(id, editingRlsId, { ...rlsForm });
    } else {
      addRls(id, { id: `sm-rls-${Date.now()}`, ...rlsForm });
    }
    resetRlsForm();
  }, [id, editingRlsId, rlsForm, addRls, updateRls, resetRlsForm]);

  const handleDeleteRls = useCallback(
    (ruleId: string) => {
      removeRls(id, ruleId);
      if (editingRlsId === ruleId) resetRlsForm();
    },
    [id, editingRlsId, removeRls, resetRlsForm],
  );


  const toggleEntityAccess = (entity: string) => {
    setEntityAccess((prev) => ({ ...prev, [entity]: !prev[entity] }));
  };

  if (!model) return <div className="p-8 text-on-surface-variant">Loading...</div>;

  return (
    <div className="flex flex-col h-[calc(100vh-var(--topbar-height))] overflow-hidden">
      <div className="px-8 pt-4 shrink-0">
        <SemanticWizardStepper currentStep={6} />
      </div>
      <div className="flex-1 flex overflow-hidden">
        <aside className="w-72 border-r border-outline-variant/15 bg-surface-container-lowest flex flex-col overflow-y-auto shrink-0">
          <div className="p-6 border-b border-outline-variant/15 sticky top-0 bg-surface-container-lowest z-10">
            <h2 className="font-headline text-lg font-bold mb-4 text-on-surface">Security</h2>
            <button
              type="button"
              onClick={() => { resetRlsForm(); setShowRlsForm(true); }}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-primary/10 text-primary hover:bg-primary/20 transition-colors border border-primary/20 font-label text-sm uppercase tracking-wider mb-3"
            >
              <Icon name="add" size={16} /> Add RLS Rule
            </button>
          </div>
        </aside>

        <div className="flex-1 overflow-y-auto">
          <div className="p-8 md:p-12 max-w-5xl mx-auto w-full flex flex-col gap-12">
            <div>
              <h2 className="font-headline text-3xl text-on-surface">Security Definitions</h2>
            </div>

            {/* Bento Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* ── Row-Level Security (col-span-2) ── */}
            <div className="lg:col-span-2 bg-surface-container-lowest border border-outline-variant/15 shadow-[8px_8px_0px_0px_rgba(196,197,216,0.4)]">
              <div className="p-4 border-b border-outline-variant/15 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Icon name="filter_alt" size={18} className="text-primary" />
                  <h3 className="font-label text-sm uppercase tracking-widest font-bold text-on-surface">
                    Row-Level Security
                  </h3>
                </div>
              </div>

              <div className="p-4 flex flex-col gap-3">
                {/* Inline add/edit form */}
                {showRlsForm && (
                  <div className="bg-surface-container-low border border-outline-variant/15 p-4 mb-2">
                    <h4 className="font-label text-xs uppercase tracking-widest text-on-surface-variant mb-3">
                      {editingRlsId ? "Edit RLS Rule" : "New RLS Rule"}
                    </h4>
                    <div className="grid grid-cols-2 gap-3 mb-3">
                      <div>
                        <label className="font-label text-xs uppercase tracking-widest text-on-surface-variant block mb-1">Rule Name</label>
                        <input
                          type="text"
                          value={rlsForm.name}
                          onChange={(e) => setRlsForm((p) => ({ ...p, name: e.target.value }))}
                          className="w-full appearance-none bg-surface-container-lowest border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
                          placeholder="e.g. Region Filter"
                        />
                      </div>
                      <div>
                        <label className="font-label text-xs uppercase tracking-widest text-on-surface-variant block mb-1">Entity</label>
                        <select
                          value={rlsForm.entity}
                          onChange={(e) => setRlsForm((p) => ({ ...p, entity: e.target.value }))}
                          className="w-full appearance-none bg-surface-container-lowest border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
                        >
                          <option value="">Select entity...</option>
                          {entityNames.map((e) => <option key={e} value={e}>{e}</option>)}
                        </select>
                      </div>
                    </div>
                    <div className="mb-3">
                      <label className="font-label text-xs uppercase tracking-widest text-on-surface-variant block mb-1">SQL Condition</label>
                      <textarea
                        value={rlsForm.condition}
                        onChange={(e) => setRlsForm((p) => ({ ...p, condition: e.target.value }))}
                        className="w-full bg-surface-container-lowest font-mono text-sm p-2 border-b-2 border-outline focus:border-primary text-on-surface outline-none transition-colors min-h-[60px]"
                        placeholder="e.g. region = CURRENT_USER_REGION()"
                      />
                    </div>
                    <div className="mb-4">
                      <label className="font-label text-xs uppercase tracking-widest text-on-surface-variant block mb-1">Roles (comma-separated)</label>
                      <input
                        type="text"
                        value={rlsForm.roles}
                        onChange={(e) => setRlsForm((p) => ({ ...p, roles: e.target.value }))}
                        className="w-full appearance-none bg-surface-container-lowest border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
                        placeholder="e.g. Analyst, Viewer"
                      />
                    </div>
                    <div className="flex gap-2">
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
                      <button type="button" onClick={() => handleDeleteRls(rule.id)} className="text-on-surface-variant hover:text-error p-1 transition-colors">
                        <Icon name="delete" size={16} />
                      </button>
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

            {/* ── Role Assignments (col-span-1) ── */}
            <div className="lg:col-span-1 bg-surface-container-lowest border border-outline-variant/15 shadow-[8px_8px_0px_0px_rgba(196,197,216,0.4)]">
              <div className="p-4 border-b border-outline-variant/15 flex items-center gap-2">
                <Icon name="badge" size={18} className="text-primary" />
                <h3 className="font-label text-sm uppercase tracking-widest font-bold text-on-surface">
                  Role Assignments
                </h3>
              </div>
              <div className="p-4">
                <label className="font-label text-xs uppercase tracking-widest text-on-surface-variant block mb-2">Select Role</label>
                <select
                  value={selectedRole}
                  onChange={(e) => setSelectedRole(e.target.value)}
                  className="w-full appearance-none bg-surface-container-low border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors mb-4"
                >
                  <option value="">Choose role...</option>
                  {MOCK_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>

                {selectedRole && (
                  <div>
                    <label className="font-label text-xs uppercase tracking-widest text-on-surface-variant block mb-3">Entity Access</label>
                    <div className="flex flex-col gap-2">
                      {entityNames.map((entity) => (
                        <label key={entity} className="flex items-center gap-3 p-2 hover:bg-surface-container-low transition-colors cursor-pointer">
                          <input
                            type="checkbox"
                            checked={entityAccess[entity] ?? false}
                            onChange={() => toggleEntityAccess(entity)}
                            className="w-4 h-4 accent-primary"
                          />
                          <span className="font-body text-sm text-on-surface">{entity}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {!selectedRole && (
                  <div className="text-center py-6">
                    <Icon name="person" size={28} className="text-on-surface-variant/40 mb-2 mx-auto" />
                    <p className="font-body text-xs text-on-surface-variant">Select a role to configure access</p>
                  </div>
                )}

                <button
                  type="button"
                  className="w-full mt-4 border border-outline-variant/15 text-on-surface font-label text-sm uppercase tracking-widest px-4 py-2 hover:bg-surface-container-low transition-colors text-center"
                >
                  Manage Roles
                </button>
              </div>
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
        </div>
      </div>
    </div>
    
  );
}
