"use client";

import { useEffect, useState, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import {
  useSemanticModelStore,
  type Relation,
  type Cardinality,
  type JoinType,
} from "@/stores/semantic-model-store";
import { SemanticWizardStepper } from "@/components/semantic-architect/semantic-wizard-stepper";

const CARDINALITIES: Cardinality[] = ["1:1", "1:N", "N:1", "N:M"];
const JOIN_TYPES: JoinType[] = ["inner", "left", "right"];

const MOCK_ENTITIES = ["orders", "customers", "products", "line_items"];
const MOCK_KEYS = ["order_id", "customer_id", "product_id", "line_item_id"];

const emptyForm = {
  sourceEntity: "",
  targetEntity: "",
  cardinality: "1:N" as Cardinality,
  primaryKey: "",
  foreignKey: "",
  joinType: "inner" as JoinType,
};

export default function SemanticWizardRelationsPage() {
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
  const modelRelations = useSemanticModelStore((s) => s.modelRelations);
  const addRelation = useSemanticModelStore((s) => s.addRelation);
  const updateRelation = useSemanticModelStore((s) => s.updateRelation);
  const removeRelation = useSemanticModelStore((s) => s.removeRelation);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [isAdding, setIsAdding] = useState(false);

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
  const relations: Relation[] = modelRelations[id] ?? [];

  const resetForm = useCallback(() => {
    setForm(emptyForm);
    setSelectedId(null);
    setIsAdding(false);
  }, []);

  const handleSelect = useCallback((relation: Relation) => {
    setSelectedId(relation.id);
    setIsAdding(false);
    setForm({
      sourceEntity: relation.sourceEntity,
      targetEntity: relation.targetEntity,
      cardinality: relation.cardinality,
      primaryKey: relation.primaryKey,
      foreignKey: relation.foreignKey,
      joinType: relation.joinType,
    });
  }, []);

  const handleAdd = useCallback(() => {
    setSelectedId(null);
    setIsAdding(true);
    setForm(emptyForm);
  }, []);

  const handleConfirm = useCallback(() => {
    if (!form.sourceEntity || !form.targetEntity) return;
    if (selectedId) {
      updateRelation(id, selectedId, { ...form });
    } else {
      const newRelation: Relation = {
        id: `sm-relation-${Date.now()}`,
        ...form,
      };
      addRelation(id, newRelation);
    }
    resetForm();
  }, [id, selectedId, form, addRelation, updateRelation, resetForm]);

  const handleDelete = useCallback(
    (relationId: string) => {
      removeRelation(id, relationId);
      if (selectedId === relationId) resetForm();
    },
    [id, selectedId, removeRelation, resetForm],
  );

  if (!model) return <div className="p-8 text-on-surface-variant">Loading...</div>;

  const showEditor = isAdding || selectedId !== null;

  return (
    <div className="flex flex-col h-[calc(100vh-var(--topbar-height))] overflow-hidden">
      <div className="px-8 pt-4 shrink-0">
        <SemanticWizardStepper currentStep={3} />
      </div>
      <div className="flex-1 overflow-y-auto">
        <div className="p-[var(--content-padding)]">
          <div className="flex gap-6">
            {/* Left Sidebar */}
            <div className="w-80 shrink-0">
              <div className="bg-surface-container-lowest border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.15)]">
                <div className="p-4 border-b border-outline-variant/15 flex items-center justify-between">
                  <h3 className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface">
                    Active Relationships
                  </h3>
                  <button
                    type="button"
                    onClick={handleAdd}
                    className="bg-primary text-on-primary font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest px-3 py-1.5 shadow-brutalist flex items-center gap-1"
                  >
                    <Icon name="add" size={16} /> Add
                  </button>
                </div>
                <div className="p-3 flex flex-col gap-2">
                  {relations.map((r) => (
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
                      <div className="flex items-center gap-2 mb-1">
                        <Icon name="link" size={14} className="text-primary" />
                        <span className="font-bold text-sm text-on-surface">
                          {r.sourceEntity} → {r.targetEntity}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="bg-primary/10 text-primary px-1.5 py-0.5 font-label text-[10px] uppercase tracking-widest">
                          {r.cardinality}
                        </span>
                        <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
                          {r.joinType}
                        </span>
                      </div>
                    </button>
                  ))}
                  {relations.length === 0 && (
                    <div className="p-6 text-center">
                      <Icon name="link_off" size={32} className="text-on-surface-variant/40 mb-2 mx-auto" />
                      <p className="font-body text-xs text-on-surface-variant">No relationships defined</p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Main Canvas */}
            <div className="flex-1">
              {showEditor ? (
                <div className="flex flex-col gap-6">
                  {/* Entity Visualizer */}
                  <div className="bg-surface-container-lowest border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.15)] p-6">
                    <h3 className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-6">
                      Entity Visualizer
                    </h3>
                    <div className="flex items-center justify-center gap-8">
                      {/* Source Entity Card */}
                      <div className="bg-surface-container-low border border-outline-variant/15 p-6 min-w-[180px] text-center">
                        <Icon name="table_chart" size={28} className="text-primary mb-2 mx-auto" />
                        <p className="font-bold text-sm text-on-surface">
                          {form.sourceEntity || "Source Entity"}
                        </p>
                        <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mt-1">
                          Source
                        </p>
                      </div>

                      {/* Cardinality Connector */}
                      <div className="flex flex-col items-center gap-1">
                        <div className="w-24 h-0.5 bg-primary" />
                        <span className="bg-primary text-on-primary px-3 py-1 font-label text-[length:var(--text-label-sm)] font-bold uppercase tracking-widest">
                          {form.cardinality}
                        </span>
                        <div className="w-24 h-0.5 bg-primary" />
                      </div>

                      {/* Target Entity Card */}
                      <div className="bg-surface-container-low border border-outline-variant/15 p-6 min-w-[180px] text-center">
                        <Icon name="table_chart" size={28} className="text-primary mb-2 mx-auto" />
                        <p className="font-bold text-sm text-on-surface">
                          {form.targetEntity || "Target Entity"}
                        </p>
                        <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mt-1">
                          Target
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Configuration Panels */}
                  <div className="grid grid-cols-2 gap-6">
                    {/* Key Mapping */}
                    <div className="bg-surface-container-lowest border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.15)] p-6">
                      <h3 className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-4">
                        Key Mapping
                      </h3>
                      <div className="flex flex-col gap-4">
                        <div>
                          <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">
                            Source Entity
                          </label>
                          <select
                            value={form.sourceEntity}
                            onChange={(e) => setForm((p) => ({ ...p, sourceEntity: e.target.value }))}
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
                        <div>
                          <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">
                            Primary Key
                          </label>
                          <select
                            value={form.primaryKey}
                            onChange={(e) => setForm((p) => ({ ...p, primaryKey: e.target.value }))}
                            className="w-full bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
                          >
                            <option value="">Select key...</option>
                            {MOCK_KEYS.map((k) => (
                              <option key={k} value={k}>{k}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">
                            Foreign Key
                          </label>
                          <select
                            value={form.foreignKey}
                            onChange={(e) => setForm((p) => ({ ...p, foreignKey: e.target.value }))}
                            className="w-full bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
                          >
                            <option value="">Select key...</option>
                            {MOCK_KEYS.map((k) => (
                              <option key={k} value={k}>{k}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>

                    {/* Cardinality Panel */}
                    <div className="bg-surface-container-lowest border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.15)] p-6">
                      <h3 className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-4">
                        Cardinality
                      </h3>
                      <div className="flex flex-col gap-4">
                        <div>
                          <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-2">
                            Cardinality Type
                          </label>
                          <div className="flex gap-2">
                            {CARDINALITIES.map((c) => (
                              <button
                                key={c}
                                type="button"
                                onClick={() => setForm((p) => ({ ...p, cardinality: c }))}
                                className={`px-3 py-1.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
                                  form.cardinality === c
                                    ? "bg-primary text-on-primary shadow-brutalist"
                                    : "border border-outline-variant/15 text-on-surface hover:bg-surface-container-low"
                                }`}
                              >
                                {c}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div>
                          <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-2">
                            Join Type
                          </label>
                          <div className="flex gap-2">
                            {JOIN_TYPES.map((j) => (
                              <button
                                key={j}
                                type="button"
                                onClick={() => setForm((p) => ({ ...p, joinType: j }))}
                                className={`px-4 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
                                  form.joinType === j
                                    ? "bg-primary text-on-primary shadow-brutalist"
                                    : "border border-outline-variant/15 text-on-surface hover:bg-surface-container-low"
                                }`}
                              >
                                {j}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex justify-end gap-3">
                    <button
                      type="button"
                      onClick={resetForm}
                      className="border border-outline-variant/15 text-on-surface font-label text-[length:var(--text-label-sm)] uppercase tracking-widest px-4 py-2 hover:bg-surface-container-low transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirm}
                      className="bg-primary text-on-primary font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest px-5 py-2 shadow-brutalist"
                    >
                      {selectedId ? "Update" : "Confirm"} Relation
                    </button>
                  </div>
                </div>
              ) : (
                <div className="bg-surface-container-lowest border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.15)] p-16 text-center">
                  <Icon name="account_tree" size={56} className="text-on-surface-variant/30 mb-4 mx-auto" />
                  <p className="font-body text-[length:var(--text-body-lg)] text-on-surface-variant mb-2">
                    Select a relationship or add a new one
                  </p>
                  <p className="font-body text-sm text-on-surface-variant/60">
                    Use the sidebar to manage entity relationships
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
