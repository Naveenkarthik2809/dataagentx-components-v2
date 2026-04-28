"use client";

import { useEffect, useState, useCallback } from "react";
import { Icon } from "@/components/ui/icon";
import {
  useSemanticModelStore,
  type MappedEntity,
  type GovernanceTag,
} from "@/stores/semantic-model-store";
import { SemanticWizardStepper } from "@/components/semantic-architect/semantic-wizard-stepper";

const DATA_TYPES = ["Currency", "Decimal", "Integer", "Percentage"];
const RETENTION_OPTIONS = ["Indefinite", "30 Days", "1 Year"];
const ACCESS_LEVELS = ["Internal", "Public", "Restricted"];
const GOV_TAGS: GovernanceTag[] = ["PII", "PHI", "Sensitive", "General"];

const MOCK_SCHEMA = [
  { table: "orders", columns: ["order_id", "order_date", "revenue_amount", "customer_id"] },
  { table: "customers", columns: ["customer_id", "customer_name", "email", "region"] },
  { table: "products", columns: ["product_id", "product_name", "category", "unit_price"] },
];

const emptyForm = {
  businessName: "",
  dataType: "Decimal",
  sqlExpression: "",
  sourceColumn: "",
  entityType: "dimension" as "dimension" | "measure",
  governanceTags: [] as GovernanceTag[],
  retentionPolicy: "Indefinite",
  accessLevel: "Internal",
};

export default function SemanticWizardMappingPage() {
  const wizardModelId = useSemanticModelStore((s) => s.wizardModelId);
  const wizardActive = useSemanticModelStore((s) => s.wizardActive);
  const wizardModelName = useSemanticModelStore((s) => s.wizardModelName);
  const id = wizardModelId ?? "";

  const data = useSemanticModelStore((s) => s.data);
  const setSelected = useSemanticModelStore((s) => s.setSelected);
  const selectedItem = useSemanticModelStore((s) => s.selectedItem);
  const create = useSemanticModelStore((s) => s.create);
  const modelMappings = useSemanticModelStore((s) => s.modelMappings);
  const addMapping = useSemanticModelStore((s) => s.addMapping);
  const updateMapping = useSemanticModelStore((s) => s.updateMapping);
  const removeMapping = useSemanticModelStore((s) => s.removeMapping);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);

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
  const mappings: MappedEntity[] = modelMappings[id] ?? [];

  const resetForm = useCallback(() => {
    setForm(emptyForm);
    setEditingId(null);
  }, []);

  const handleEdit = useCallback(
    (mapping: MappedEntity) => {
      setEditingId(mapping.id);
      setForm({
        businessName: mapping.businessName,
        dataType: mapping.dataType,
        sqlExpression: mapping.sqlExpression,
        sourceColumn: mapping.sourceColumn,
        entityType: mapping.entityType,
        governanceTags: [...mapping.governanceTags],
        retentionPolicy: mapping.retentionPolicy,
        accessLevel: mapping.accessLevel,
      });
    },
    [],
  );

  const handleSave = useCallback(() => {
    if (!form.businessName.trim()) return;
    if (editingId) {
      updateMapping(id, editingId, { ...form });
    } else {
      const newMapping: MappedEntity = {
        id: `sm-mapping-${Date.now()}`,
        ...form,
      };
      addMapping(id, newMapping);
    }
    resetForm();
  }, [id, editingId, form, addMapping, updateMapping, resetForm]);

  const handleDelete = useCallback(
    (mappingId: string) => {
      removeMapping(id, mappingId);
      if (editingId === mappingId) resetForm();
    },
    [id, editingId, removeMapping, resetForm],
  );

  const toggleTag = (tag: GovernanceTag) => {
    setForm((prev) => ({
      ...prev,
      governanceTags: prev.governanceTags.includes(tag)
        ? prev.governanceTags.filter((t) => t !== tag)
        : [...prev.governanceTags, tag],
    }));
  };

  const handleColumnClick = (col: string) => {
    setForm((prev) => ({ ...prev, sourceColumn: col, businessName: prev.businessName || col }));
  };

  if (!model) return <div className="p-8 text-on-surface-variant">Loading...</div>;

  return (
    <div className="flex flex-col h-[calc(100vh-var(--topbar-height))] overflow-hidden">
      <div className="px-8 pt-4 shrink-0">
        <SemanticWizardStepper currentStep={2} />
      </div>
      <div className="flex-1 overflow-y-auto">
        <div className="p-[var(--content-padding)]">
          <div className="grid grid-cols-12 gap-6">
            {/* Left: Raw Schema Browser */}
            <div className="col-span-3">
              <div className="bg-surface-container-lowest border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.15)]">
                <div className="p-4 border-b border-outline-variant/15 flex items-center gap-2">
                  <Icon name="database" size={18} className="text-primary" />
                  <h3 className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface">
                    Raw Schema
                  </h3>
                </div>
                <div className="p-3 flex flex-col gap-2">
                  {MOCK_SCHEMA.map((table) => (
                    <div key={table.table}>
                      <div className="flex items-center gap-2 px-2 py-1.5">
                        <Icon name="table_chart" size={16} className="text-on-surface-variant" />
                        <span className="font-label text-xs font-bold uppercase tracking-wider text-on-surface">
                          {table.table}
                        </span>
                      </div>
                      <div className="ml-6 flex flex-col">
                        {table.columns.map((col) => (
                          <button
                            key={col}
                            type="button"
                            onClick={() => handleColumnClick(col)}
                            className={`text-left px-2 py-1 text-xs font-body transition-colors hover:bg-surface-container-high ${
                              form.sourceColumn === col
                                ? "text-primary bg-primary/5"
                                : "text-on-surface-variant"
                            }`}
                          >
                            {col}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Center/Right: Editor + Mapped List */}
            <div className="col-span-9 flex flex-col gap-6">
              {/* Mapping Form */}
              <div className="bg-surface-container-lowest border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.15)] p-6">
                <h3 className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-4">
                  {editingId ? "Edit Mapping" : "New Mapping"}
                </h3>

                {form.sourceColumn && (
                  <div className="mb-4 flex items-center gap-2 text-xs font-label text-primary">
                    <Icon name="link" size={14} />
                    Source: <span className="font-bold">{form.sourceColumn}</span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4 mb-4">
                  <div>
                    <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">
                      Business Name
                    </label>
                    <input
                      type="text"
                      value={form.businessName}
                      onChange={(e) => setForm((p) => ({ ...p, businessName: e.target.value }))}
                      className="w-full bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
                      placeholder="e.g. Total Revenue"
                    />
                  </div>
                  <div>
                    <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">
                      Data Type
                    </label>
                    <select
                      value={form.dataType}
                      onChange={(e) => setForm((p) => ({ ...p, dataType: e.target.value }))}
                      className="w-full bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
                    >
                      {DATA_TYPES.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="mb-4">
                  <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">
                    SQL Expression
                  </label>
                  <textarea
                    value={form.sqlExpression}
                    onChange={(e) => setForm((p) => ({ ...p, sqlExpression: e.target.value }))}
                    className="w-full bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-mono text-sm p-3 outline-none transition-colors min-h-[80px]"
                    placeholder="e.g. SUM(orders.revenue_amount)"
                  />
                </div>

                <div className="mb-4">
                  <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-2">
                    Entity Type
                  </label>
                  <div className="flex gap-2">
                    {(["dimension", "measure"] as const).map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, entityType: type }))}
                        className={`px-4 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
                          form.entityType === type
                            ? "bg-primary text-on-primary shadow-brutalist"
                            : "border border-outline-variant/15 text-on-surface hover:bg-surface-container-low"
                        }`}
                      >
                        {type}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mb-4">
                  <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-2">
                    Governance Tags
                  </label>
                  <div className="flex gap-2">
                    {GOV_TAGS.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleTag(tag)}
                        className={`px-3 py-1.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
                          form.governanceTags.includes(tag)
                            ? "bg-primary text-on-primary shadow-brutalist"
                            : "border border-outline-variant/15 text-on-surface-variant hover:bg-surface-container-low"
                        }`}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 mb-6">
                  <div>
                    <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">
                      Retention Policy
                    </label>
                    <select
                      value={form.retentionPolicy}
                      onChange={(e) => setForm((p) => ({ ...p, retentionPolicy: e.target.value }))}
                      className="w-full bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
                    >
                      {RETENTION_OPTIONS.map((o) => (
                        <option key={o} value={o}>{o}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">
                      Access Level
                    </label>
                    <select
                      value={form.accessLevel}
                      onChange={(e) => setForm((p) => ({ ...p, accessLevel: e.target.value }))}
                      className="w-full bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
                    >
                      {ACCESS_LEVELS.map((l) => (
                        <option key={l} value={l}>{l}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={handleSave}
                    className="bg-primary text-on-primary font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest px-5 py-2 shadow-brutalist"
                  >
                    {editingId ? "Update" : "Save"} Mapping
                  </button>
                  <button
                    type="button"
                    onClick={resetForm}
                    className="border border-outline-variant/15 text-on-surface font-label text-[length:var(--text-label-sm)] uppercase tracking-widest px-4 py-2 hover:bg-surface-container-low transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </div>

              {/* Mapped Business Entities List */}
              <div className="bg-surface-container-lowest border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.15)] p-6">
                <h3 className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-4">
                  Mapped Business Entities ({mappings.length})
                </h3>
                <div className="flex flex-col gap-3">
                  {mappings.map((m) => (
                    <div
                      key={m.id}
                      className={`flex items-center justify-between p-4 border border-outline-variant/15 transition-colors ${
                        editingId === m.id
                          ? "border-l-4 border-primary bg-surface-container-high"
                          : "bg-surface-container-lowest hover:border-outline-variant/40"
                      }`}
                    >
                      <div className="flex items-center gap-4">
                        <div className="w-9 h-9 bg-surface-container-low flex items-center justify-center border border-outline-variant/15">
                          <Icon
                            name={m.entityType === "measure" ? "functions" : "category"}
                            size={18}
                            className="text-primary"
                          />
                        </div>
                        <div>
                          <h4 className="font-bold text-sm text-on-surface">{m.businessName}</h4>
                          <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
                            {m.sourceColumn} · {m.dataType}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span
                          className={`px-2 py-0.5 font-label text-[10px] uppercase tracking-widest ${
                            m.entityType === "measure"
                              ? "bg-primary/10 text-primary"
                              : "bg-surface-container-high text-on-surface-variant"
                          }`}
                        >
                          {m.entityType}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleEdit(m)}
                          className="text-on-surface-variant hover:text-primary p-1 transition-colors"
                        >
                          <Icon name="edit" size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(m.id)}
                          className="text-on-surface-variant hover:text-error p-1 transition-colors"
                        >
                          <Icon name="delete" size={16} />
                        </button>
                      </div>
                    </div>
                  ))}
                  {mappings.length === 0 && (
                    <div className="border-2 border-dashed border-outline-variant/30 p-10 text-center">
                      <Icon name="schema" size={40} className="text-on-surface-variant/40 mb-3 mx-auto" />
                      <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant">
                        No mapped entities yet. Select a column from the schema browser and fill in the form above.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
