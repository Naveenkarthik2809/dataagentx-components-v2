"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { Icon } from "@/components/ui/icon";
import {
  useSemanticModelStore,
  type Relation,
  type Cardinality,
  type JoinType,
  type SemanticTable,
} from "@/stores/semantic-model-store";
import { SemanticWizardStepper } from "@/components/semantic-architect/semantic-wizard-stepper";

const CARDINALITIES: Cardinality[] = ["1:1", "1:N", "N:1", "N:M"];
const JOIN_TYPES: { value: JoinType; label: string; icon: string }[] = [
  { value: "inner", label: "Inner Join", icon: "join_inner" },
  { value: "left", label: "Left Join", icon: "join_left" },
  { value: "right", label: "Right Join", icon: "join_right" },
];

const FALLBACK_ENTITIES = [
  { name: "Patient", icon: "person", columns: [
    { name: "patient_id", type: "PK" }, { name: "first_name", type: "VARCHAR" }, { name: "date_of_birth", type: "DATE" },
  ]},
  { name: "Encounter", icon: "medical_services", columns: [
    { name: "encounter_id", type: "PK" }, { name: "patient_id", type: "FK" }, { name: "encounter_date", type: "DATETIME" },
  ]},
  { name: "Provider", icon: "badge", columns: [
    { name: "provider_id", type: "PK" }, { name: "provider_name", type: "VARCHAR" }, { name: "specialty_id", type: "FK" },
  ]},
  { name: "Location", icon: "location_on", columns: [
    { name: "location_id", type: "PK" }, { name: "location_name", type: "VARCHAR" }, { name: "region", type: "VARCHAR" },
  ]},
];

const emptyForm = {
  sourceEntity: "",
  targetEntity: "",
  cardinality: "1:N" as Cardinality,
  primaryKey: "",
  foreignKey: "",
  joinType: "inner" as JoinType,
};

export default function SemanticWizardRelationsPage() {
  const wizardModelId = useSemanticModelStore((s) => s.wizardModelId);
  const wizardActive = useSemanticModelStore((s) => s.wizardActive);
  const wizardModelName = useSemanticModelStore((s) => s.wizardModelName);
  const id = wizardModelId ?? "";

  const data = useSemanticModelStore((s) => s.data);
  const setSelected = useSemanticModelStore((s) => s.setSelected);
  const selectedItem = useSemanticModelStore((s) => s.selectedItem);
  const create = useSemanticModelStore((s) => s.create);
  const modelRelations = useSemanticModelStore((s) => s.modelRelations);
  const modelTables = useSemanticModelStore((s) => s.modelTables);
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
  const tables: SemanticTable[] = modelTables[id] ?? [];

  // Build entity list from tables or fallback
  const entities = useMemo(() => {
    if (tables.length > 0) {
      return tables.map((t) => ({
        name: t.name,
        icon: "table_chart",
        columns: [
          { name: `${t.name}_id`, type: "PK" },
          { name: `${t.name}_name`, type: "VARCHAR" },
          { name: "created_at", type: "DATETIME" },
        ],
      }));
    }
    return FALLBACK_ENTITIES;
  }, [tables]);

  const entityNames = entities.map((e) => e.name);

  // Get columns for a given entity
  const getEntityColumns = (name: string) =>
    entities.find((e) => e.name === name)?.columns ?? [];

  const getEntityIcon = (name: string) =>
    entities.find((e) => e.name === name)?.icon ?? "table_chart";

  const sourceEntity = entities.find((e) => e.name === form.sourceEntity);
  const targetEntity = entities.find((e) => e.name === form.targetEntity);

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
      addRelation(id, { id: `sm-rel-${Date.now()}`, ...form });
    }
    resetForm();
  }, [id, selectedId, form, addRelation, updateRelation, resetForm]);

  const handleDelete = useCallback((relId: string) => {
    removeRelation(id, relId);
    if (selectedId === relId) resetForm();
  }, [id, selectedId, removeRelation, resetForm]);

  if (!model) return <div className="p-8 text-on-surface-variant">Loading...</div>;

  const showEditor = isAdding || selectedId !== null;

  return (
    <div className="flex flex-col h-[calc(100vh-var(--topbar-height))] overflow-hidden">
      <div className="px-8 pt-4 shrink-0">
        <SemanticWizardStepper currentStep={3} />
      </div>
      <div className="flex-1 flex overflow-hidden">
        {/* Relationships Sidebar */}
        <aside className="w-72 border-r border-outline-variant/15 bg-surface-container-lowest flex flex-col overflow-y-auto shrink-0">
          <div className="p-6 border-b border-outline-variant/15 sticky top-0 bg-surface-container-lowest z-10">
            <h2 className="font-headline text-lg font-bold mb-4 text-on-surface">Active Relationships</h2>
            <button type="button" onClick={handleAdd}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-primary/10 text-primary hover:bg-primary/20 transition-colors border border-primary/20 font-label text-sm uppercase tracking-wider">
              <Icon name="add" size={18} />
              Add Relationship
            </button>
          </div>
          <div className="flex flex-col p-4 gap-2">
            {relations.map((r) => {
              const isActive = selectedId === r.id;
              return (
                <button key={r.id} type="button" onClick={() => handleSelect(r)}
                  className={`flex flex-col text-left p-4 cursor-pointer relative transition-colors ${
                    isActive
                      ? "border border-primary bg-primary/5"
                      : "border border-outline-variant/30 hover:border-outline-variant hover:bg-surface-container-low"
                  }`}>
                  {isActive && <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary" />}
                  <div className="flex justify-between items-center mb-1">
                    <span className={`font-headline ${isActive ? "font-bold" : "font-medium"} text-on-surface`}>
                      {r.sourceEntity} <Icon name="arrow_forward" size={14} className="inline align-middle text-outline" /> {r.targetEntity}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-label text-[10px] uppercase bg-surface-container-high px-1.5 py-0.5 text-on-surface-variant border border-outline-variant/30">
                      {r.cardinality}
                    </span>
                    <span className="font-body text-xs text-on-surface-variant capitalize">{r.joinType} Join</span>
                  </div>
                </button>
              );
            })}
            {relations.length === 0 && (
              <div className="p-8 text-center">
                <Icon name="account_tree" size={32} className="text-on-surface-variant/40 mb-2 mx-auto" />
                <p className="font-body text-xs text-on-surface-variant">No relationships defined yet</p>
              </div>
            )}
          </div>
        </aside>

        {/* Workspace Canvas */}
        <div className="flex-1 overflow-y-auto">
          {showEditor ? (
            <div className="p-8 md:p-12 max-w-5xl mx-auto w-full flex flex-col gap-12">
              {/* Entity Relationship Visualizer */}
              <section className="bg-surface-container-lowest p-8 border border-outline-variant/15 shadow-[8px_8px_0px_0px_rgba(196,197,216,0.15)] flex flex-col md:flex-row items-stretch justify-between gap-8">
                {/* Source Entity */}
                <div className="flex-1 w-full border border-outline-variant/30 bg-surface-container-low p-6 relative">
                  <div className="absolute -top-3 left-4 bg-primary text-on-primary px-2 py-0.5 font-label text-[10px] uppercase tracking-widest">
                    Source Entity
                  </div>
                  {sourceEntity ? (
                    <>
                      <div className="flex items-center gap-3 mb-4">
                        <div className="w-8 h-8 bg-primary/10 text-primary flex items-center justify-center">
                          <Icon name={sourceEntity.icon} size={18} />
                        </div>
                        <h3 className="font-headline text-xl font-bold">{sourceEntity.name}</h3>
                      </div>
                      <div className="flex flex-col gap-0">
                        {sourceEntity.columns.map((col) => {
                          const isPK = col.type === "PK";
                          const isFK = col.name === form.foreignKey;
                          return (
                            <div key={col.name} className={`flex justify-between items-center py-2 border-b border-outline-variant/15 ${isFK ? "bg-primary/5 -mx-2 px-2" : ""}`}>
                              <span className={`font-body text-sm flex items-center gap-2 ${isFK ? "text-primary font-medium" : "text-on-surface-variant"}`}>
                                {isPK && <Icon name="key" size={16} />}
                                {isFK && <Icon name="link" size={16} />}
                                {col.name}
                              </span>
                              <span className={`font-label text-[10px] uppercase px-1.5 py-0.5 ${
                                isPK ? "bg-surface-variant" : isFK ? "bg-primary text-on-primary" : "text-outline"
                              }`}>
                                {isPK ? "PK" : isFK ? "FK" : col.type}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <div className="text-center py-8">
                      <Icon name="table_chart" size={32} className="text-on-surface-variant/30 mb-2 mx-auto" />
                      <p className="font-body text-xs text-on-surface-variant">Select source entity below</p>
                    </div>
                  )}
                </div>

                {/* Relationship Connector */}
                <div className="flex flex-col items-center justify-center shrink-0 w-32 relative">
                  <div className="w-full h-0.5 bg-primary absolute top-1/2 -translate-y-1/2 z-0" />
                  <div className="bg-surface-container-lowest px-4 py-2 border-2 border-primary z-10 font-headline font-bold text-primary flex flex-col items-center">
                    <span>{form.cardinality}</span>
                    <Icon name="arrow_forward" size={16} className="mt-1" />
                  </div>
                </div>

                {/* Target Entity */}
                <div className="flex-1 w-full border border-outline-variant/30 bg-surface-container-low p-6 relative">
                  <div className="absolute -top-3 left-4 bg-secondary text-on-secondary px-2 py-0.5 font-label text-[10px] uppercase tracking-widest">
                    Target Entity
                  </div>
                  {targetEntity ? (
                    <>
                      <div className="flex items-center gap-3 mb-4">
                        <div className="w-8 h-8 bg-secondary/10 text-secondary flex items-center justify-center">
                          <Icon name={targetEntity.icon} size={18} />
                        </div>
                        <h3 className="font-headline text-xl font-bold">{targetEntity.name}</h3>
                      </div>
                      <div className="flex flex-col gap-0">
                        {targetEntity.columns.map((col) => {
                          const isPK = col.type === "PK";
                          const isFK = col.name === form.foreignKey;
                          return (
                            <div key={col.name} className={`flex justify-between items-center py-2 border-b border-outline-variant/15 ${isFK ? "bg-primary/5 -mx-2 px-2" : ""}`}>
                              <span className={`font-body text-sm flex items-center gap-2 ${isFK ? "text-primary font-medium" : "text-on-surface-variant"}`}>
                                {isPK && <Icon name="key" size={16} />}
                                {isFK && <Icon name="link" size={16} />}
                                {col.name}
                              </span>
                              <span className={`font-label text-[10px] uppercase px-1.5 py-0.5 ${
                                isPK ? "bg-surface-variant" : isFK ? "bg-primary text-on-primary" : "text-outline"
                              }`}>
                                {isPK ? "PK" : isFK ? "FK" : col.type}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <div className="text-center py-8">
                      <Icon name="table_chart" size={32} className="text-on-surface-variant/30 mb-2 mx-auto" />
                      <p className="font-body text-xs text-on-surface-variant">Select target entity below</p>
                    </div>
                  )}
                </div>
              </section>

              {/* Configuration Panels — Bento Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Key Mapping */}
                <section className="bg-surface-container-lowest p-8 border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.15)]">
                  <h3 className="font-headline text-lg font-bold mb-6 flex items-center gap-2">
                    <Icon name="key" size={20} className="text-primary" /> Key Mapping
                  </h3>
                  <div className="flex flex-col gap-6">
                    <div>
                      <label className="block font-label text-xs uppercase tracking-widest text-on-surface-variant mb-2">Source Entity</label>
                      <select value={form.sourceEntity}
                        onChange={(e) => setForm((p) => ({ ...p, sourceEntity: e.target.value, primaryKey: "" }))}
                        className="w-full appearance-none bg-surface-container-low border-b-2 border-outline focus:border-primary text-on-surface font-body p-3 outline-none transition-colors cursor-pointer">
                        <option value="">Select entity...</option>
                        {entityNames.map((e) => <option key={e} value={e}>{e}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block font-label text-xs uppercase tracking-widest text-on-surface-variant mb-2">Primary Key (Origin)</label>
                      <select value={form.primaryKey}
                        onChange={(e) => setForm((p) => ({ ...p, primaryKey: e.target.value }))}
                        className="w-full appearance-none bg-surface-container-low border-b-2 border-outline focus:border-primary text-on-surface font-body p-3 outline-none transition-colors cursor-pointer">
                        <option value="">Select key...</option>
                        {getEntityColumns(form.sourceEntity).map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block font-label text-xs uppercase tracking-widest text-on-surface-variant mb-2">Target Entity</label>
                      <select value={form.targetEntity}
                        onChange={(e) => setForm((p) => ({ ...p, targetEntity: e.target.value, foreignKey: "" }))}
                        className="w-full appearance-none bg-surface-container-low border-b-2 border-outline focus:border-primary text-on-surface font-body p-3 outline-none transition-colors cursor-pointer">
                        <option value="">Select entity...</option>
                        {entityNames.map((e) => <option key={e} value={e}>{e}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block font-label text-xs uppercase tracking-widest text-on-surface-variant mb-2">Foreign Key (Destination)</label>
                      <select value={form.foreignKey}
                        onChange={(e) => setForm((p) => ({ ...p, foreignKey: e.target.value }))}
                        className="w-full appearance-none bg-surface-container-low border-b-2 border-outline focus:border-primary text-on-surface font-body p-3 outline-none transition-colors cursor-pointer">
                        <option value="">Select key...</option>
                        {getEntityColumns(form.targetEntity).map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                      </select>
                    </div>
                  </div>
                </section>

                {/* Cardinality & Join Type */}
                <section className="bg-surface-container-lowest p-8 border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.15)] flex flex-col gap-8">
                  <div>
                    <h3 className="font-headline text-lg font-bold mb-6 flex items-center gap-2">
                      <Icon name="mediation" size={20} className="text-primary" /> Cardinality
                    </h3>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block font-label text-xs uppercase tracking-widest text-on-surface-variant mb-2">
                          Source ({form.sourceEntity || "..."})
                        </label>
                        <select value={form.cardinality.split(":")[0] === "N" ? "Many (*)" : "One (1)"}
                          onChange={(e) => {
                            const src = e.target.value === "Many (*)" ? "N" : "1";
                            const tgt = form.cardinality.split(":")[1] ?? "N";
                            setForm((p) => ({ ...p, cardinality: `${src}:${tgt}` as Cardinality }));
                          }}
                          className="w-full appearance-none bg-surface-container-low border-b-2 border-outline focus:border-primary text-on-surface font-body p-3 outline-none transition-colors cursor-pointer">
                          <option>One (1)</option>
                          <option>Many (*)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-label text-xs uppercase tracking-widest text-on-surface-variant mb-2">
                          Target ({form.targetEntity || "..."})
                        </label>
                        <select value={form.cardinality.split(":")[1] === "N" || form.cardinality.split(":")[1] === "M" ? "Many (*)" : "One (1)"}
                          onChange={(e) => {
                            const src = form.cardinality.split(":")[0] ?? "1";
                            const tgt = e.target.value === "Many (*)" ? "N" : "1";
                            setForm((p) => ({ ...p, cardinality: `${src}:${tgt}` as Cardinality }));
                          }}
                          className="w-full appearance-none bg-surface-container-low border-b-2 border-outline focus:border-primary text-on-surface font-body p-3 outline-none transition-colors cursor-pointer">
                          <option>One (1)</option>
                          <option>Many (*)</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  <div>
                    <h3 className="font-headline text-lg font-bold mb-6 flex items-center gap-2">
                      <Icon name="join_inner" size={20} className="text-primary" /> Relationship Properties
                    </h3>
                    <label className="block font-label text-xs uppercase tracking-widest text-on-surface-variant mb-2">Join Type</label>
                    <div className="flex flex-wrap gap-3">
                      {JOIN_TYPES.map((jt) => (
                        <button key={jt.value} type="button"
                          onClick={() => setForm((p) => ({ ...p, joinType: jt.value }))}
                          className={`px-4 py-2 font-body text-sm font-medium transition-colors flex items-center gap-2 ${
                            form.joinType === jt.value
                              ? "bg-primary/10 border border-primary text-primary"
                              : "border border-outline-variant/30 bg-surface-container-low text-on-surface hover:border-outline-variant"
                          }`}>
                          <Icon name={jt.icon} size={18} />
                          {jt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </section>
              </div>

              {/* Bottom Actions */}
              <div className="flex justify-end gap-4 pt-8 pb-12 border-t border-outline-variant/15 mt-4">
                <button type="button" onClick={resetForm}
                  className="px-6 py-2 border border-outline-variant bg-transparent text-on-surface font-label text-sm uppercase tracking-wider hover:bg-surface-container-low transition-colors">
                  Cancel
                </button>
                <button type="button" onClick={handleConfirm}
                  className="px-8 py-2 bg-primary text-on-primary font-label text-sm uppercase tracking-wider shadow-[4px_4px_0px_0px_rgba(196,197,216,0.4)] hover:shadow-none hover:translate-x-1 hover:translate-y-1 active:translate-x-1 active:translate-y-1 transition-all">
                  {selectedId ? "Update Relation" : "Confirm Relation"}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center">
              <div className="text-center">
                <Icon name="account_tree" size={56} className="text-on-surface-variant/30 mb-4 mx-auto" />
                <p className="font-body text-lg text-on-surface-variant mb-2">Select a relationship or add a new one</p>
                <p className="font-body text-sm text-on-surface-variant/60">Use the sidebar to manage entity relationships</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
