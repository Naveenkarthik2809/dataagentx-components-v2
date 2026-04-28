"use client";

import { useEffect, useState, useCallback } from "react";
import { Icon } from "@/components/ui/icon";
import {
  useSemanticModelStore,
  type RlsRule,
  type ColumnMasking,
} from "@/stores/semantic-model-store";
import { SemanticWizardStepper } from "@/components/semantic-architect/semantic-wizard-stepper";

const MOCK_ENTITIES = ["orders", "customers", "products", "line_items"];
const MOCK_ROLES = ["Admin", "Analyst", "Viewer", "Data Engineer", "Manager"];
const MASKING_PATTERNS = ["Full Mask", "Partial Mask", "Hash", "Redact", "None"];
const MOCK_DATA_TYPES = ["string", "integer", "email", "phone", "ssn"];

const emptyRlsForm = { name: "", entity: "", condition: "", roles: "" };
const emptyMaskingForm = { column: "", entity: "", dataType: "", pattern: "", exemptRoles: "" };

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
  const addRls = useSemanticModelStore((s) => s.addRls);
  const updateRls = useSemanticModelStore((s) => s.updateRls);
  const removeRls = useSemanticModelStore((s) => s.removeRls);
  const modelMasking = useSemanticModelStore((s) => s.modelMasking);
  const addMasking = useSemanticModelStore((s) => s.addMasking);
  const updateMasking = useSemanticModelStore((s) => s.updateMasking);
  const removeMasking = useSemanticModelStore((s) => s.removeMasking);

  const [rlsForm, setRlsForm] = useState(emptyRlsForm);
  const [editingRlsId, setEditingRlsId] = useState<string | null>(null);
  const [showRlsForm, setShowRlsForm] = useState(false);

  const [maskingForm, setMaskingForm] = useState(emptyMaskingForm);
  const [editingMaskingId, setEditingMaskingId] = useState<string | null>(null);
  const [showMaskingForm, setShowMaskingForm] = useState(false);
  const [maskingSearch, setMaskingSearch] = useState("");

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
  const maskingRules: ColumnMasking[] = modelMasking[id] ?? [];
  const filteredMasking = maskingRules.filter((m) =>
    `${m.entity}.${m.column}`.toLowerCase().includes(maskingSearch.toLowerCase()),
  );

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

  /* ── Masking handlers ── */
  const resetMaskingForm = useCallback(() => {
    setMaskingForm(emptyMaskingForm);
    setEditingMaskingId(null);
    setShowMaskingForm(false);
  }, []);

  const handleEditMasking = useCallback((masking: ColumnMasking) => {
    setEditingMaskingId(masking.id);
    setMaskingForm({
      column: masking.column,
      entity: masking.entity,
      dataType: masking.dataType,
      pattern: masking.pattern,
      exemptRoles: masking.exemptRoles,
    });
    setShowMaskingForm(true);
  }, []);

  const handleSaveMasking = useCallback(() => {
    if (!maskingForm.column.trim()) return;
    if (editingMaskingId) {
      updateMasking(id, editingMaskingId, { ...maskingForm });
    } else {
      addMasking(id, { id: `sm-masking-${Date.now()}`, ...maskingForm });
    }
    resetMaskingForm();
  }, [id, editingMaskingId, maskingForm, addMasking, updateMasking, resetMaskingForm]);

  const handleDeleteMasking = useCallback(
    (maskingId: string) => {
      removeMasking(id, maskingId);
      if (editingMaskingId === maskingId) resetMaskingForm();
    },
    [id, editingMaskingId, removeMasking, resetMaskingForm],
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
      <div className="flex-1 overflow-y-auto">
        <div className="p-[var(--content-padding)]">
          {/* Header */}
          <header className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6 border-b border-outline-variant/15 pb-6 mb-8">
            <div>
              <h1 className="font-headline text-3xl text-on-surface">Security Definitions</h1>
              <p className="font-body text-sm text-on-surface-variant mt-2">
                Configure row-level security, role assignments, and column-level masking policies.
              </p>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                className="border border-outline-variant/15 text-on-surface font-label text-sm uppercase tracking-widest px-4 py-2 hover:bg-surface-container-low transition-colors"
              >
                Discard Changes
              </button>
              <button
                type="button"
                className="bg-primary text-on-primary font-label text-sm uppercase tracking-widest font-bold px-5 py-2 shadow-[2px_2px_0px_0px_rgba(196,197,216,0.3)]"
              >
                Save &amp; Apply
              </button>
            </div>
          </header>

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
                <button
                  type="button"
                  onClick={() => { resetRlsForm(); setShowRlsForm(true); }}
                  className="bg-primary text-on-primary font-label text-sm uppercase tracking-widest font-bold px-3 py-1.5 shadow-[2px_2px_0px_0px_rgba(196,197,216,0.3)] flex items-center gap-1"
                >
                  <Icon name="add" size={16} /> Add Rule
                </button>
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
                          {MOCK_ENTITIES.map((e) => <option key={e} value={e}>{e}</option>)}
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
                      {MOCK_ENTITIES.map((entity) => (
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

            {/* ── Column-Level Masking (col-span-3) ── */}
            <div className="lg:col-span-3 bg-surface-container-lowest border border-outline-variant/15 shadow-[8px_8px_0px_0px_rgba(196,197,216,0.4)]">
              <div className="p-4 border-b border-outline-variant/15 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Icon name="visibility_off" size={18} className="text-primary" />
                  <h3 className="font-label text-sm uppercase tracking-widest font-bold text-on-surface">
                    Column-Level Masking
                  </h3>
                </div>
                <div className="flex items-center gap-3">
                  <div className="relative">
                    <Icon name="search" size={16} className="absolute left-2 top-1/2 -translate-y-1/2 text-on-surface-variant" />
                    <input
                      type="text"
                      value={maskingSearch}
                      onChange={(e) => setMaskingSearch(e.target.value)}
                      placeholder="Search columns..."
                      className="bg-surface-container-low border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm pl-8 pr-2 py-1.5 outline-none transition-colors"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => { resetMaskingForm(); setShowMaskingForm(true); }}
                    className="bg-primary text-on-primary font-label text-sm uppercase tracking-widest font-bold px-3 py-1.5 shadow-[2px_2px_0px_0px_rgba(196,197,216,0.3)] flex items-center gap-1"
                  >
                    <Icon name="add" size={16} /> Add Masking
                  </button>
                </div>
              </div>

              {/* Inline add form */}
              {showMaskingForm && (
                <div className="p-4 bg-surface-container-low border-b border-outline-variant/15">
                  <h4 className="font-label text-xs uppercase tracking-widest text-on-surface-variant mb-3">
                    {editingMaskingId ? "Edit Masking Rule" : "New Masking Rule"}
                  </h4>
                  <div className="grid grid-cols-5 gap-3 mb-4">
                    <div>
                      <label className="font-label text-xs uppercase tracking-widest text-on-surface-variant block mb-1">Column</label>
                      <input type="text" value={maskingForm.column} onChange={(e) => setMaskingForm((p) => ({ ...p, column: e.target.value }))}
                        className="w-full appearance-none bg-surface-container-lowest border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors" placeholder="Column name" />
                    </div>
                    <div>
                      <label className="font-label text-xs uppercase tracking-widest text-on-surface-variant block mb-1">Entity</label>
                      <select value={maskingForm.entity} onChange={(e) => setMaskingForm((p) => ({ ...p, entity: e.target.value }))}
                        className="w-full appearance-none bg-surface-container-lowest border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors">
                        <option value="">Entity...</option>
                        {MOCK_ENTITIES.map((e) => <option key={e} value={e}>{e}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="font-label text-xs uppercase tracking-widest text-on-surface-variant block mb-1">Data Type</label>
                      <select value={maskingForm.dataType} onChange={(e) => setMaskingForm((p) => ({ ...p, dataType: e.target.value }))}
                        className="w-full appearance-none bg-surface-container-lowest border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors">
                        <option value="">Type...</option>
                        {MOCK_DATA_TYPES.map((d) => <option key={d} value={d}>{d}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="font-label text-xs uppercase tracking-widest text-on-surface-variant block mb-1">Pattern</label>
                      <select value={maskingForm.pattern} onChange={(e) => setMaskingForm((p) => ({ ...p, pattern: e.target.value }))}
                        className="w-full appearance-none bg-surface-container-lowest border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors">
                        <option value="">Pattern...</option>
                        {MASKING_PATTERNS.map((p) => <option key={p} value={p}>{p}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="font-label text-xs uppercase tracking-widest text-on-surface-variant block mb-1">Exempt Roles</label>
                      <input type="text" value={maskingForm.exemptRoles} onChange={(e) => setMaskingForm((p) => ({ ...p, exemptRoles: e.target.value }))}
                        className="w-full appearance-none bg-surface-container-lowest border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors" placeholder="e.g. Admin" />
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={handleSaveMasking} className="bg-primary text-on-primary font-label text-sm uppercase tracking-widest font-bold px-5 py-2 shadow-[2px_2px_0px_0px_rgba(196,197,216,0.3)]">
                      {editingMaskingId ? "Update" : "Save"} Masking
                    </button>
                    <button type="button" onClick={resetMaskingForm} className="border border-outline-variant/15 text-on-surface font-label text-sm uppercase tracking-widest px-4 py-2 hover:bg-surface-container-low transition-colors">
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Masking table */}
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-outline-variant/15">
                      <th className="text-left p-3 font-label text-xs uppercase tracking-widest text-on-surface-variant">Entity.Column</th>
                      <th className="text-left p-3 font-label text-xs uppercase tracking-widest text-on-surface-variant">Data Type</th>
                      <th className="text-left p-3 font-label text-xs uppercase tracking-widest text-on-surface-variant">Masking Pattern</th>
                      <th className="text-left p-3 font-label text-xs uppercase tracking-widest text-on-surface-variant">Exempt Roles</th>
                      <th className="text-left p-3 font-label text-xs uppercase tracking-widest text-on-surface-variant">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredMasking.map((m, idx) => (
                      <tr key={m.id} className={`border-b border-outline-variant/10 hover:bg-surface-container-low transition-colors ${idx % 2 === 1 ? "bg-surface-container-low/50" : ""}`}>
                        <td className="p-3 font-semibold text-sm text-on-surface">{m.entity}.{m.column}</td>
                        <td className="p-3 font-body text-sm text-on-surface-variant">{m.dataType}</td>
                        <td className="p-3">
                          <select
                            value={m.pattern}
                            onChange={(e) => updateMasking(id, m.id, { pattern: e.target.value })}
                            className="appearance-none bg-surface-container-low border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-1 outline-none transition-colors"
                          >
                            {MASKING_PATTERNS.map((p) => <option key={p} value={p}>{p}</option>)}
                          </select>
                        </td>
                        <td className="p-3 font-body text-sm text-on-surface-variant">{m.exemptRoles}</td>
                        <td className="p-3">
                          <div className="flex gap-1">
                            <button type="button" onClick={() => handleEditMasking(m)} className="text-on-surface-variant hover:text-primary p-1 transition-colors">
                              <Icon name="edit" size={16} />
                            </button>
                            <button type="button" onClick={() => handleDeleteMasking(m.id)} className="text-on-surface-variant hover:text-error p-1 transition-colors">
                              <Icon name="delete" size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filteredMasking.length === 0 && (
                      <tr>
                        <td colSpan={5} className="p-8 text-center">
                          <Icon name="visibility_off" size={32} className="text-on-surface-variant/40 mb-2 mx-auto" />
                          <p className="font-body text-xs text-on-surface-variant">No masking rules defined</p>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
