"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { Icon } from "@/components/ui/icon";
import {
  useSemanticModelStore,
  type MappedEntity,
  type GovernanceTag,
  type SemanticTable,
} from "@/stores/semantic-model-store";
import { SemanticWizardStepper } from "@/components/semantic-architect/semantic-wizard-stepper";

const DATA_TYPES = ["Currency (USD)", "Decimal", "Integer", "Percentage", "String", "Date"];
const RETENTION_OPTIONS = ["Indefinite", "30 Days", "90 Days", "1 Year", "3 Years"];
const ACCESS_LEVELS = ["Internal", "Public", "Restricted", "Confidential"];
const GOV_TAGS: GovernanceTag[] = ["PII", "PHI", "Sensitive", "General"];

const COLUMN_ICONS: Record<string, string> = {
  id: "key", _id: "key", date: "calendar_today", _date: "calendar_today",
  amount: "numbers", revenue: "numbers", price: "numbers", count: "numbers",
  name: "badge", email: "alternate_email",
};

function getColumnIcon(col: string): string {
  for (const [key, icon] of Object.entries(COLUMN_ICONS)) {
    if (col.toLowerCase().includes(key)) return icon;
  }
  return "tag";
}

/** Mock schema derived from model tables, with fallback */
const FALLBACK_SCHEMA = [
  { table: "fact_sales", columns: ["order_id", "order_date", "revenue_amount", "discount_amount", "customer_id"] },
  { table: "dim_customers", columns: ["customer_id", "customer_name", "email", "region", "segment"] },
  { table: "dim_products", columns: ["product_id", "product_name", "category", "unit_price"] },
];

type EditorTab = "calculation" | "properties" | "governance";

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
  const modelTables = useSemanticModelStore((s) => s.modelTables);
  const addMapping = useSemanticModelStore((s) => s.addMapping);
  const updateMapping = useSemanticModelStore((s) => s.updateMapping);
  const removeMapping = useSemanticModelStore((s) => s.removeMapping);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [activeTab, setActiveTab] = useState<EditorTab>("calculation");
  const [schemaSearch, setSchemaSearch] = useState("");
  const [selectedTable, setSelectedTable] = useState<string | null>(null);
  /** Custom columns added per table: { tableName: ["col_name", ...] } */
  const [customColumns, setCustomColumns] = useState<Record<string, string[]>>({});
  /** The index of the custom column currently being edited (in the form) */
  const [editingCustomCol, setEditingCustomCol] = useState<{ table: string; index: number } | null>(null);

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
  const tables: SemanticTable[] = modelTables[id] ?? [];

  // Build schema from saved tables or use fallback
  const baseSchema = useMemo(() => {
    if (tables.length > 0) {
      return tables.map((t) => ({
        table: t.name,
        columns: ["id", "name", "status", "created_at"].map((c) => `${t.name}_${c}`),
      }));
    }
    return FALLBACK_SCHEMA;
  }, [tables]);

  // Merge custom columns into schema
  const schema = useMemo(() => {
    return baseSchema.map((tbl) => ({
      ...tbl,
      columns: [...tbl.columns, ...(customColumns[tbl.table] ?? [])],
    }));
  }, [baseSchema, customColumns]);

  // Filter schema by search
  const filteredSchema = useMemo(() => {
    if (!schemaSearch) return schema;
    const q = schemaSearch.toLowerCase();
    return schema.map((s) => ({
      ...s,
      columns: s.columns.filter((c) => c.toLowerCase().includes(q)),
    })).filter((s) => s.columns.length > 0 || s.table.toLowerCase().includes(q));
  }, [schema, schemaSearch]);

  const resetForm = useCallback(() => {
    setForm(emptyForm);
    setEditingId(null);
    setEditingCustomCol(null);
    setActiveTab("calculation");
  }, []);

  const handleEdit = useCallback((mapping: MappedEntity) => {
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
    setActiveTab("calculation");
  }, []);

  const handleSave = useCallback(() => {
    if (!form.businessName.trim()) return;
    if (editingId) {
      updateMapping(id, editingId, { ...form });
    } else {
      addMapping(id, { id: `sm-mapping-${Date.now()}`, ...form });
    }
    resetForm();
  }, [id, editingId, form, addMapping, updateMapping, resetForm]);

  const handleDelete = useCallback((mappingId: string) => {
    removeMapping(id, mappingId);
    if (editingId === mappingId) resetForm();
  }, [id, editingId, removeMapping, resetForm]);

  const toggleTag = (tag: GovernanceTag) => {
    setForm((prev) => ({
      ...prev,
      governanceTags: prev.governanceTags.includes(tag)
        ? prev.governanceTags.filter((t) => t !== tag)
        : [...prev.governanceTags, tag],
    }));
  };

  const handleColumnClick = (table: string, col: string) => {
    const fullCol = `${table}.${col}`;
    setSelectedTable(table);
    setForm((prev) => ({
      ...prev,
      sourceColumn: fullCol,
      businessName: prev.businessName || col.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
    }));
  };

  const handleAddCustomColumn = () => {
    const targetTable = selectedTable || (schema.length > 0 ? schema[0].table : "custom");
    const colName = `new_column_${Date.now() % 10000}`;

    // Add the custom column to the table's column list
    setCustomColumns((prev) => ({
      ...prev,
      [targetTable]: [...(prev[targetTable] ?? []), colName],
    }));

    const newIndex = (customColumns[targetTable] ?? []).length;
    setEditingCustomCol({ table: targetTable, index: newIndex });
    setSelectedTable(targetTable);
    setEditingId(null);
    setForm({
      ...emptyForm,
      sourceColumn: `${targetTable}.${colName}`,
      businessName: "",
      entityType: "measure",
    });
    setActiveTab("calculation");
  };

  /** When the user renames the custom column in the form, sync it back to the schema */
  const handleCustomColNameChange = (newName: string) => {
    if (!editingCustomCol) return;
    const { table, index } = editingCustomCol;
    const cleanName = newName.toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "");
    setCustomColumns((prev) => {
      const cols = [...(prev[table] ?? [])];
      cols[index] = cleanName;
      return { ...prev, [table]: cols };
    });
    setForm((prev) => ({
      ...prev,
      sourceColumn: `${table}.${cleanName}`,
    }));
  };

  const handleDeleteCustomCol = (table: string, colName: string) => {
    setCustomColumns((prev) => ({
      ...prev,
      [table]: (prev[table] ?? []).filter((c) => c !== colName),
    }));
    if (form.sourceColumn === `${table}.${colName}`) {
      resetForm();
    }
  };

  // SQL expression line count for line numbers
  const sqlLines = (form.sqlExpression || "\n\n\n").split("\n");

  if (!model) return <div className="p-8 text-on-surface-variant">Loading...</div>;

  return (
    <div className="flex flex-col h-[calc(100vh-var(--topbar-height))] overflow-hidden">
      <div className="px-8 pt-4 shrink-0">
        <SemanticWizardStepper currentStep={2} />
      </div>
      <div className="flex-1 overflow-y-auto">
        <div className="p-8 max-w-[1600px] mx-auto w-full flex flex-col gap-8">
          {/* Page Header */}
          <div className="flex justify-between items-end">
            <div>
              <h2 className="font-headline text-4xl font-bold tracking-tighter text-on-surface mb-2">Business Mapping</h2>
              <p className="font-body text-on-surface-variant max-w-2xl">
                Translate raw database columns into business-friendly dimensions and measures. Define custom calculated columns to enhance semantic meaning.
              </p>
            </div>
            <button type="button" onClick={handleAddCustomColumn}
              className="bg-surface-container-lowest text-primary font-label text-sm font-bold uppercase tracking-widest px-4 py-2 border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.4)] flex items-center gap-2 hover:bg-surface-container-low transition-colors shrink-0">
              <Icon name="add" size={18} />
              Add Custom Column
            </button>
          </div>

          {/* Mapping Workspace Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 flex-1">
            {/* Left Panel: Raw Schema */}
            <div className="lg:col-span-3 flex flex-col gap-4 min-w-0">
              <div className="bg-surface-container-lowest p-4 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.15)] flex-1 overflow-hidden">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="font-headline font-bold text-lg tracking-tight uppercase truncate">Raw Schema</h3>
                  <Icon name="filter_list" size={20} className="text-outline shrink-0" />
                </div>
                <div className="relative mb-6">
                  <Icon name="search" size={18} className="absolute left-3 top-2.5 text-outline" />
                  <input type="text" value={schemaSearch} onChange={(e) => setSchemaSearch(e.target.value)}
                    placeholder="Search columns..."
                    className="w-full bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary pl-10 pr-3 py-2 font-body text-sm outline-none transition-colors placeholder:text-outline" />
                </div>

                <div className="overflow-y-auto max-h-[calc(100vh-380px)]">
                  {filteredSchema.map((tbl) => (
                    <div key={tbl.table} className="mb-4">
                      <div
                        onClick={() => setSelectedTable(tbl.table)}
                        className={`flex items-center gap-2 font-label text-xs font-bold uppercase tracking-widest mb-2 p-2 cursor-pointer overflow-hidden transition-colors ${
                          selectedTable === tbl.table
                            ? "bg-primary/10 text-primary"
                            : "bg-surface-container-low text-on-surface hover:bg-surface-container"
                        }`}>
                        <Icon name="table_chart" size={16} className="shrink-0" />
                        <span className="truncate">{tbl.table}</span>
                      </div>
                      <ul className="flex flex-col gap-0.5 pl-2">
                        {tbl.columns.map((col) => {
                          const isActive = form.sourceColumn === `${tbl.table}.${col}`;
                          const isCustom = (customColumns[tbl.table] ?? []).includes(col);
                          const isEditingThis = editingCustomCol?.table === tbl.table
                            && (customColumns[tbl.table] ?? [])[editingCustomCol.index] === col;
                          return (
                            <li key={col}
                              onClick={() => handleColumnClick(tbl.table, col)}
                              className={`flex items-center gap-2 p-1.5 cursor-pointer transition-colors border-l-2 min-w-0 group/col ${
                                isActive
                                  ? "bg-surface-container border-primary"
                                  : "border-transparent hover:bg-surface-container hover:border-outline"
                              }`}>
                              <Icon name={isCustom ? "add_circle" : getColumnIcon(col)} size={14}
                                className={`shrink-0 ${isActive ? "text-primary" : isCustom ? "text-tertiary" : "text-outline"}`} />
                              {isEditingThis ? (
                                <input
                                  type="text"
                                  value={col}
                                  onChange={(e) => handleCustomColNameChange(e.target.value)}
                                  onClick={(e) => e.stopPropagation()}
                                  autoFocus
                                  className="font-body text-xs bg-surface-container-low border-0 border-b border-primary px-1 py-0.5 outline-none w-full min-w-0"
                                />
                              ) : (
                                <span className={`font-body text-xs truncate ${isActive ? "font-bold text-on-surface" : "text-on-surface-variant"}`}>
                                  {col}
                                  {isCustom && <span className="text-tertiary ml-1">*</span>}
                                </span>
                              )}
                              {isCustom && !isEditingThis && (
                                <button type="button"
                                  onClick={(e) => { e.stopPropagation(); handleDeleteCustomCol(tbl.table, col); }}
                                  className="ml-auto shrink-0 text-outline hover:text-error opacity-0 group-hover/col:opacity-100 transition-opacity">
                                  <Icon name="close" size={12} />
                                </button>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Center/Right Panel: Editor + Mapped List */}
            <div className="lg:col-span-9 flex flex-col gap-6">
              {/* Editor Card */}
              <div className="bg-surface-container-lowest shadow-[8px_8px_0px_0px_rgba(196,197,216,0.4)] flex flex-col border border-outline-variant/15 relative">
                {/* Editing badge */}
                {(editingId || form.sourceColumn) && (
                  <div className="absolute -top-3 -right-3 bg-primary text-on-primary font-label text-xs uppercase tracking-widest px-3 py-1 shadow-[2px_2px_0px_0px_rgba(25,28,29,1)]">
                    {editingId ? "Editing" : "New"}
                  </div>
                )}

                {/* Tab Bar */}
                <div className="flex border-b border-surface-container-high">
                  {([
                    { key: "calculation" as EditorTab, label: "Custom Calculation", icon: "code" },
                    { key: "properties" as EditorTab, label: "Properties", icon: "settings_ethernet" },
                    { key: "governance" as EditorTab, label: "Governance", icon: "gavel" },
                  ]).map((tab) => (
                    <button key={tab.key} type="button" onClick={() => setActiveTab(tab.key)}
                      className={`px-6 py-4 font-label text-sm uppercase tracking-widest flex items-center gap-2 transition-colors ${
                        activeTab === tab.key
                          ? "bg-surface-container-low border-r border-surface-container-high text-primary font-bold"
                          : "text-outline hover:bg-surface-container cursor-pointer"
                      }`}>
                      <Icon name={tab.icon} size={18} />
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Tab Content: Custom Calculation */}
                {activeTab === "calculation" && (
                  <div className="p-6 flex flex-col gap-6">
                    {/* Source entity indicator */}
                    {form.sourceColumn && (
                      <div className="flex items-center gap-2 px-3 py-2 bg-surface-container-low border-l-4 border-primary">
                        <Icon name="table_chart" size={16} className="text-primary shrink-0" />
                        <span className="font-label text-xs uppercase tracking-widest text-on-surface-variant">Source:</span>
                        <span className="font-label text-xs uppercase tracking-widest text-primary font-bold truncate">{form.sourceColumn}</span>
                      </div>
                    )}

                    {/* Editable column name for custom columns */}
                    {editingCustomCol && (
                      <div>
                        <label className="font-label text-xs uppercase tracking-widest text-outline block mb-2">Column Name (in schema)</label>
                        <input type="text"
                          value={(customColumns[editingCustomCol.table] ?? [])[editingCustomCol.index] ?? ""}
                          onChange={(e) => handleCustomColNameChange(e.target.value)}
                          placeholder="e.g. net_revenue"
                          className="w-full bg-surface-container-low border-0 border-b-2 border-primary focus:border-primary px-3 py-2 font-mono text-sm outline-none transition-colors" />
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-6">
                      <div>
                        <label className="font-label text-xs uppercase tracking-widest text-outline block mb-2">Business Name</label>
                        <input type="text" value={form.businessName}
                          onChange={(e) => setForm((p) => ({ ...p, businessName: e.target.value }))}
                          placeholder="e.g. Net Revenue"
                          className="w-full bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary px-3 py-2 font-headline text-lg font-bold outline-none transition-colors" />
                      </div>
                      <div>
                        <label className="font-label text-xs uppercase tracking-widest text-outline block mb-2">Data Type</label>
                        <select value={form.dataType}
                          onChange={(e) => setForm((p) => ({ ...p, dataType: e.target.value }))}
                          className="w-full bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary px-3 py-2 font-body text-sm outline-none transition-colors appearance-none">
                          {DATA_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                        </select>
                      </div>
                    </div>

                    {/* SQL Expression with line numbers */}
                    <div>
                      <label className="font-label text-xs uppercase tracking-widest text-outline mb-2 flex justify-between">
                        <span>SQL Expression</span>
                        <span className="text-primary cursor-pointer hover:underline">Format Code</span>
                      </label>
                      <div className="bg-surface border border-outline-variant/30 min-h-[160px] relative flex">
                        {/* Line numbers */}
                        <div className="text-outline/50 select-none flex flex-col text-right w-8 border-r border-outline-variant/30 py-4 pr-2 font-mono text-sm shrink-0">
                          {sqlLines.map((_, i) => <span key={i}>{i + 1}</span>)}
                        </div>
                        <textarea value={form.sqlExpression}
                          onChange={(e) => setForm((p) => ({ ...p, sqlExpression: e.target.value }))}
                          placeholder={"SUM(\n  table.column - COALESCE(table.discount, 0)\n)"}
                          className="flex-1 bg-transparent font-mono text-sm p-4 outline-none text-on-surface-variant resize-none min-h-[160px]" />
                      </div>
                    </div>

                    {/* Entity Type toggle */}
                    <div>
                      <label className="font-label text-xs uppercase tracking-widest text-outline block mb-2">Entity Type</label>
                      <div className="flex gap-3">
                        {(["dimension", "measure"] as const).map((type) => (
                          <button key={type} type="button"
                            onClick={() => setForm((p) => ({ ...p, entityType: type }))}
                            className={`px-4 py-2 font-label text-sm uppercase tracking-widest transition-colors ${
                              form.entityType === type
                                ? "bg-primary text-on-primary shadow-[2px_2px_0px_0px_rgba(25,28,29,1)]"
                                : "border border-outline-variant/30 text-on-surface hover:bg-surface-container"
                            }`}>
                            {type}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Action buttons */}
                    <div className="flex justify-end gap-4 mt-2">
                      <button type="button" onClick={resetForm}
                        className="font-label text-sm uppercase tracking-widest text-on-surface px-4 py-2 border border-outline-variant/15 hover:bg-surface-container transition-colors">
                        Cancel
                      </button>
                      <button type="button" onClick={handleSave}
                        className="bg-primary text-on-primary font-label text-sm uppercase tracking-widest px-6 py-2 hover:bg-primary-container transition-colors shadow-[2px_2px_0px_0px_rgba(25,28,29,1)]">
                        {editingId ? "Update Column" : "Save Column"}
                      </button>
                    </div>
                  </div>
                )}

                {/* Tab Content: Properties */}
                {activeTab === "properties" && (
                  <div className="p-6 flex flex-col gap-6">
                    <div className="grid grid-cols-2 gap-6">
                      <div>
                        <label className="font-label text-xs uppercase tracking-widest text-outline block mb-2">Business Name</label>
                        <input type="text" value={form.businessName}
                          onChange={(e) => setForm((p) => ({ ...p, businessName: e.target.value }))}
                          className="w-full bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary px-3 py-2 font-headline text-lg font-bold outline-none transition-colors" />
                      </div>
                      <div>
                        <label className="font-label text-xs uppercase tracking-widest text-outline block mb-2">Data Type</label>
                        <select value={form.dataType}
                          onChange={(e) => setForm((p) => ({ ...p, dataType: e.target.value }))}
                          className="w-full bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary px-3 py-2 font-body text-sm outline-none transition-colors appearance-none">
                          {DATA_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="font-label text-xs uppercase tracking-widest text-outline block mb-2">Source Column</label>
                      <div className="bg-surface-container-low border-b-2 border-outline px-3 py-2 font-mono text-sm text-on-surface-variant">
                        {form.sourceColumn || "Select a column from the Raw Schema panel →"}
                      </div>
                    </div>
                    <div>
                      <label className="font-label text-xs uppercase tracking-widest text-outline block mb-2">Entity Type</label>
                      <div className="flex gap-3">
                        {(["dimension", "measure"] as const).map((type) => (
                          <button key={type} type="button"
                            onClick={() => setForm((p) => ({ ...p, entityType: type }))}
                            className={`px-4 py-2 font-label text-sm uppercase tracking-widest transition-colors ${
                              form.entityType === type
                                ? "bg-primary text-on-primary shadow-[2px_2px_0px_0px_rgba(25,28,29,1)]"
                                : "border border-outline-variant/30 text-on-surface hover:bg-surface-container"
                            }`}>
                            {type}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex justify-end gap-4 mt-2">
                      <button type="button" onClick={resetForm}
                        className="font-label text-sm uppercase tracking-widest text-on-surface px-4 py-2 border border-outline-variant/15 hover:bg-surface-container transition-colors">
                        Cancel
                      </button>
                      <button type="button" onClick={handleSave}
                        className="bg-primary text-on-primary font-label text-sm uppercase tracking-widest px-6 py-2 shadow-[2px_2px_0px_0px_rgba(25,28,29,1)]">
                        {editingId ? "Update Column" : "Save Column"}
                      </button>
                    </div>
                  </div>
                )}

                {/* Tab Content: Governance */}
                {activeTab === "governance" && (
                  <div className="p-6 flex flex-col gap-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                      <div>
                        <label className="font-label text-xs uppercase tracking-widest text-outline block mb-4">Governance Tags</label>
                        <div className="flex flex-wrap gap-2">
                          {GOV_TAGS.map((tag) => (
                            <button key={tag} type="button" onClick={() => toggleTag(tag)}
                              className={`px-3 py-1.5 font-label text-xs uppercase tracking-widest transition-colors ${
                                form.governanceTags.includes(tag)
                                  ? "bg-surface-container-low border border-primary text-primary"
                                  : "border border-outline-variant/30 hover:bg-surface-container"
                              }`}>
                              {tag}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="flex flex-col gap-6">
                        <div>
                          <label className="font-label text-xs uppercase tracking-widest text-outline block mb-2">Retention Policy</label>
                          <select value={form.retentionPolicy}
                            onChange={(e) => setForm((p) => ({ ...p, retentionPolicy: e.target.value }))}
                            className="w-full bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary px-3 py-2 font-body text-sm outline-none transition-colors appearance-none">
                            {RETENTION_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                          </select>
                        </div>
                        <div>
                          <label className="font-label text-xs uppercase tracking-widest text-outline block mb-2">Access Level</label>
                          <select value={form.accessLevel}
                            onChange={(e) => setForm((p) => ({ ...p, accessLevel: e.target.value }))}
                            className="w-full bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary px-3 py-2 font-body text-sm outline-none transition-colors appearance-none">
                            {ACCESS_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
                          </select>
                        </div>
                      </div>
                    </div>
                    <div className="flex justify-end gap-4 mt-2">
                      <button type="button" onClick={resetForm}
                        className="font-label text-sm uppercase tracking-widest text-on-surface px-4 py-2 border border-outline-variant/15 hover:bg-surface-container transition-colors">
                        Cancel
                      </button>
                      <button type="button" onClick={handleSave}
                        className="bg-primary text-on-primary font-label text-sm uppercase tracking-widest px-6 py-2 shadow-[2px_2px_0px_0px_rgba(25,28,29,1)]">
                        {editingId ? "Update Column" : "Save Column"}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Mapped Business Entities List */}
              <div className="bg-surface-container-lowest p-6 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.15)] flex-1">
                <h3 className="font-headline font-bold text-lg tracking-tight uppercase mb-6 border-b border-surface-container-high pb-4">
                  Mapped Business Entities
                </h3>
                <div className="flex flex-col gap-4">
                  {mappings.map((m) => {
                    const isMeasure = m.entityType === "measure";
                    const isEditing = editingId === m.id;
                    return (
                      <div key={m.id}
                        className={`flex items-center justify-between p-4 transition-colors group ${
                          isMeasure
                            ? "bg-surface-container-lowest border border-outline-variant/30 shadow-[2px_2px_0px_0px_rgba(196,197,216,0.4)]"
                            : "bg-surface-container-low hover:bg-surface-container"
                        }`}>
                        <div className="flex items-center gap-4">
                          <div className={`w-10 h-10 flex items-center justify-center border ${
                            isMeasure
                              ? "bg-primary-container/10 border-primary-container/30"
                              : "bg-surface border-outline-variant/30"
                          }`}>
                            <Icon name={isMeasure ? "functions" : "calendar_month"} size={20}
                              className={isMeasure ? "text-primary" : "text-outline"} />
                          </div>
                          <div>
                            <div className={`font-headline font-bold text-md ${isMeasure ? "text-primary" : "text-on-surface"}`}>
                              {m.businessName}
                            </div>
                            <div className="font-label text-xs uppercase tracking-widest text-outline">
                              {m.sqlExpression || m.sourceColumn}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-6">
                          <span className={`font-label text-xs uppercase tracking-widest px-2 py-1 ${
                            isMeasure
                              ? "bg-primary/10 text-primary"
                              : "bg-surface-container-high"
                          }`}>
                            {m.entityType}
                          </span>
                          <button type="button" onClick={() => handleEdit(m)}
                            className={`transition-colors ${
                              isMeasure
                                ? "text-primary hover:text-primary-container"
                                : "text-outline hover:text-primary opacity-0 group-hover:opacity-100"
                            }`}>
                            <Icon name="edit" size={20} />
                          </button>
                          <button type="button" onClick={() => handleDelete(m.id)}
                            className="text-outline hover:text-error opacity-0 group-hover:opacity-100 transition-colors">
                            <Icon name="delete" size={20} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  {mappings.length === 0 && (
                    <div className="border-2 border-dashed border-outline-variant/30 p-10 text-center">
                      <Icon name="schema" size={40} className="text-on-surface-variant/40 mb-3 mx-auto" />
                      <p className="font-body text-on-surface-variant">
                        No mapped entities yet. Select a column from the Raw Schema panel and define its business mapping.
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
