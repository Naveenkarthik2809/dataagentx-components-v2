"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { useParams } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import {
  useSemanticModelStore,
  type MappedEntity,
  type GovernanceTag,
  type SemanticTable,
} from "@/stores/semantic-model-store";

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

const FALLBACK_SCHEMA = [
  { table: "fact_sales", columns: ["order_id", "order_date", "revenue_amount", "discount_amount", "customer_id"] },
  { table: "dim_customers", columns: ["customer_id", "customer_name", "email", "region", "segment"] },
  { table: "dim_products", columns: ["product_id", "product_name", "category", "unit_price"] },
];

type EditorTab = "calculation" | "properties" | "governance";

const emptyForm = {
  businessName: "", dataType: "Decimal", sqlExpression: "", sourceColumn: "",
  entityType: "dimension" as "dimension" | "measure",
  governanceTags: [] as GovernanceTag[], retentionPolicy: "Indefinite", accessLevel: "Internal",
};

export default function SemanticModelMappingPage() {
  const params = useParams();
  const id = params.id as string;
  const data = useSemanticModelStore((s) => s.data);
  const setSelected = useSemanticModelStore((s) => s.setSelected);
  const selectedItem = useSemanticModelStore((s) => s.selectedItem);
  const modelMappings = useSemanticModelStore((s) => s.modelMappings);
  const modelTables = useSemanticModelStore((s) => s.modelTables);
  const addMapping = useSemanticModelStore((s) => s.addMapping);
  const updateMapping = useSemanticModelStore((s) => s.updateMapping);
  const removeMapping = useSemanticModelStore((s) => s.removeMapping);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [activeTab, setActiveTab] = useState<EditorTab>("calculation");
  const [schemaSearch, setSchemaSearch] = useState("");

  useEffect(() => {
    const model = data.find((m) => m.id === id) ?? null;
    setSelected(model);
  }, [id, data, setSelected]);

  const model = selectedItem;
  const mappings: MappedEntity[] = modelMappings[id] ?? [];
  const tables: SemanticTable[] = modelTables[id] ?? [];

  const schema = useMemo(() => {
    if (tables.length > 0) return tables.map((t) => ({ table: t.name, columns: ["id", "name", "status", "created_at"].map((c) => `${t.name}_${c}`) }));
    return FALLBACK_SCHEMA;
  }, [tables]);

  const filteredSchema = useMemo(() => {
    if (!schemaSearch) return schema;
    const q = schemaSearch.toLowerCase();
    return schema.map((s) => ({ ...s, columns: s.columns.filter((c) => c.toLowerCase().includes(q)) })).filter((s) => s.columns.length > 0);
  }, [schema, schemaSearch]);

  const resetForm = useCallback(() => { setForm(emptyForm); setEditingId(null); setActiveTab("calculation"); }, []);
  const handleEdit = useCallback((m: MappedEntity) => { setEditingId(m.id); setForm({ businessName: m.businessName, dataType: m.dataType, sqlExpression: m.sqlExpression, sourceColumn: m.sourceColumn, entityType: m.entityType, governanceTags: [...m.governanceTags], retentionPolicy: m.retentionPolicy, accessLevel: m.accessLevel }); setActiveTab("calculation"); }, []);
  const handleSave = useCallback(() => { if (!form.businessName.trim()) return; if (editingId) updateMapping(id, editingId, { ...form }); else addMapping(id, { id: `sm-mapping-${Date.now()}`, ...form }); resetForm(); }, [id, editingId, form, addMapping, updateMapping, resetForm]);
  const handleDelete = useCallback((mid: string) => { removeMapping(id, mid); if (editingId === mid) resetForm(); }, [id, editingId, removeMapping, resetForm]);
  const toggleTag = (tag: GovernanceTag) => setForm((p) => ({ ...p, governanceTags: p.governanceTags.includes(tag) ? p.governanceTags.filter((t) => t !== tag) : [...p.governanceTags, tag] }));
  const handleColumnClick = (table: string, col: string) => setForm((p) => ({ ...p, sourceColumn: `${table}.${col}`, businessName: p.businessName || col.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) }));
  const sqlLines = (form.sqlExpression || "\n\n\n").split("\n");

  if (!model) return <div className="p-8 text-on-surface-variant">Loading...</div>;

  return (
    <div className="p-8 max-w-[1600px] mx-auto w-full flex flex-col gap-8">
      <div className="flex justify-between items-end">
        <div>
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-primary block mb-1">{model.name}</span>
          <h2 className="font-headline text-4xl font-bold tracking-tighter text-on-surface mb-2">Business Mapping</h2>
          <p className="font-body text-on-surface-variant max-w-2xl">Translate raw database columns into business-friendly dimensions and measures.</p>
        </div>
        <button type="button" onClick={resetForm} className="bg-surface-container-lowest text-primary font-label text-sm font-bold uppercase tracking-widest px-4 py-2 border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.4)] flex items-center gap-2 hover:bg-surface-container-low transition-colors shrink-0">
          <Icon name="add" size={18} /> Add Custom Column
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 flex-1">
        {/* Raw Schema */}
        <div className="lg:col-span-3">
          <div className="bg-surface-container-lowest p-4 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.15)]">
            <div className="flex items-center justify-between mb-6">
              <h3 className="font-headline font-bold text-lg tracking-tight uppercase">Raw Schema</h3>
              <Icon name="filter_list" size={20} className="text-outline" />
            </div>
            <div className="relative mb-6">
              <Icon name="search" size={18} className="absolute left-3 top-2.5 text-outline" />
              <input type="text" value={schemaSearch} onChange={(e) => setSchemaSearch(e.target.value)} placeholder="Search columns..."
                className="w-full bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary pl-10 pr-3 py-2 font-body text-sm outline-none transition-colors placeholder:text-outline" />
            </div>
            {filteredSchema.map((tbl) => (
              <div key={tbl.table} className="mb-4">
                <div className="flex items-center gap-2 font-label text-sm font-bold uppercase tracking-widest text-on-surface mb-3 p-2 bg-surface-container-low">
                  <Icon name="table_chart" size={18} /> {tbl.table}
                </div>
                <ul className="flex flex-col gap-1 pl-2">
                  {tbl.columns.map((col) => {
                    const isActive = form.sourceColumn === `${tbl.table}.${col}`;
                    return (
                      <li key={col} onClick={() => handleColumnClick(tbl.table, col)}
                        className={`flex items-center gap-3 p-2 cursor-pointer transition-colors border-l-2 ${isActive ? "bg-surface-container border-primary" : "border-transparent hover:bg-surface-container hover:border-outline"}`}>
                        <Icon name={getColumnIcon(col)} size={16} className={isActive ? "text-primary" : "text-outline"} />
                        <span className={`font-body text-sm ${isActive ? "font-bold" : ""}`}>{col}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* Editor + Mapped List */}
        <div className="lg:col-span-9 flex flex-col gap-6">
          <div className="bg-surface-container-lowest shadow-[8px_8px_0px_0px_rgba(196,197,216,0.4)] flex flex-col border border-outline-variant/15 relative">
            {(editingId || form.sourceColumn) && <div className="absolute -top-3 -right-3 bg-primary text-on-primary font-label text-xs uppercase tracking-widest px-3 py-1 shadow-[2px_2px_0px_0px_rgba(25,28,29,1)]">{editingId ? "Editing" : "New"}</div>}
            <div className="flex border-b border-surface-container-high">
              {([{ key: "calculation" as EditorTab, label: "Custom Calculation", icon: "code" }, { key: "properties" as EditorTab, label: "Properties", icon: "settings_ethernet" }, { key: "governance" as EditorTab, label: "Governance", icon: "gavel" }]).map((tab) => (
                <button key={tab.key} type="button" onClick={() => setActiveTab(tab.key)} className={`px-6 py-4 font-label text-sm uppercase tracking-widest flex items-center gap-2 transition-colors ${activeTab === tab.key ? "bg-surface-container-low border-r border-surface-container-high text-primary font-bold" : "text-outline hover:bg-surface-container"}`}>
                  <Icon name={tab.icon} size={18} /> {tab.label}
                </button>
              ))}
            </div>
            {activeTab === "calculation" && (
              <div className="p-6 flex flex-col gap-6">
                <div className="grid grid-cols-2 gap-6">
                  <div><label className="font-label text-xs uppercase tracking-widest text-outline block mb-2">Business Name</label><input type="text" value={form.businessName} onChange={(e) => setForm((p) => ({ ...p, businessName: e.target.value }))} className="w-full bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary px-3 py-2 font-headline text-lg font-bold outline-none transition-colors" /></div>
                  <div><label className="font-label text-xs uppercase tracking-widest text-outline block mb-2">Data Type</label><select value={form.dataType} onChange={(e) => setForm((p) => ({ ...p, dataType: e.target.value }))} className="w-full bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary px-3 py-2 font-body text-sm outline-none transition-colors appearance-none">{DATA_TYPES.map((t) => <option key={t}>{t}</option>)}</select></div>
                </div>
                <div>
                  <label className="font-label text-xs uppercase tracking-widest text-outline mb-2 flex justify-between"><span>SQL Expression</span><span className="text-primary cursor-pointer hover:underline">Format Code</span></label>
                  <div className="bg-surface border border-outline-variant/30 min-h-[160px] relative flex">
                    <div className="text-outline/50 select-none flex flex-col text-right w-8 border-r border-outline-variant/30 py-4 pr-2 font-mono text-sm shrink-0">{sqlLines.map((_, i) => <span key={i}>{i + 1}</span>)}</div>
                    <textarea value={form.sqlExpression} onChange={(e) => setForm((p) => ({ ...p, sqlExpression: e.target.value }))} placeholder={"SUM(\n  table.column\n)"} className="flex-1 bg-transparent font-mono text-sm p-4 outline-none text-on-surface-variant resize-none min-h-[160px]" />
                  </div>
                </div>
                <div className="flex justify-end gap-4"><button type="button" onClick={resetForm} className="font-label text-sm uppercase tracking-widest text-on-surface px-4 py-2 border border-outline-variant/15 hover:bg-surface-container transition-colors">Cancel</button><button type="button" onClick={handleSave} className="bg-primary text-on-primary font-label text-sm uppercase tracking-widest px-6 py-2 shadow-[2px_2px_0px_0px_rgba(25,28,29,1)]">{editingId ? "Update" : "Save"} Column</button></div>
              </div>
            )}
            {activeTab === "governance" && (
              <div className="p-6 flex flex-col gap-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div><label className="font-label text-xs uppercase tracking-widest text-outline block mb-4">Governance Tags</label><div className="flex flex-wrap gap-2">{GOV_TAGS.map((tag) => (<button key={tag} type="button" onClick={() => toggleTag(tag)} className={`px-3 py-1.5 font-label text-xs uppercase tracking-widest transition-colors ${form.governanceTags.includes(tag) ? "bg-surface-container-low border border-primary text-primary" : "border border-outline-variant/30 hover:bg-surface-container"}`}>{tag}</button>))}</div></div>
                  <div className="flex flex-col gap-6">
                    <div><label className="font-label text-xs uppercase tracking-widest text-outline block mb-2">Retention Policy</label><select value={form.retentionPolicy} onChange={(e) => setForm((p) => ({ ...p, retentionPolicy: e.target.value }))} className="w-full bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary px-3 py-2 font-body text-sm outline-none transition-colors appearance-none">{RETENTION_OPTIONS.map((o) => <option key={o}>{o}</option>)}</select></div>
                    <div><label className="font-label text-xs uppercase tracking-widest text-outline block mb-2">Access Level</label><select value={form.accessLevel} onChange={(e) => setForm((p) => ({ ...p, accessLevel: e.target.value }))} className="w-full bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary px-3 py-2 font-body text-sm outline-none transition-colors appearance-none">{ACCESS_LEVELS.map((l) => <option key={l}>{l}</option>)}</select></div>
                  </div>
                </div>
                <div className="flex justify-end gap-4"><button type="button" onClick={resetForm} className="font-label text-sm uppercase tracking-widest text-on-surface px-4 py-2 border border-outline-variant/15 hover:bg-surface-container transition-colors">Cancel</button><button type="button" onClick={handleSave} className="bg-primary text-on-primary font-label text-sm uppercase tracking-widest px-6 py-2 shadow-[2px_2px_0px_0px_rgba(25,28,29,1)]">{editingId ? "Update" : "Save"} Column</button></div>
              </div>
            )}
            {activeTab === "properties" && (
              <div className="p-6 flex flex-col gap-6">
                <div className="grid grid-cols-2 gap-6">
                  <div><label className="font-label text-xs uppercase tracking-widest text-outline block mb-2">Business Name</label><input type="text" value={form.businessName} onChange={(e) => setForm((p) => ({ ...p, businessName: e.target.value }))} className="w-full bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary px-3 py-2 font-headline text-lg font-bold outline-none transition-colors" /></div>
                  <div><label className="font-label text-xs uppercase tracking-widest text-outline block mb-2">Data Type</label><select value={form.dataType} onChange={(e) => setForm((p) => ({ ...p, dataType: e.target.value }))} className="w-full bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary px-3 py-2 font-body text-sm outline-none transition-colors appearance-none">{DATA_TYPES.map((t) => <option key={t}>{t}</option>)}</select></div>
                </div>
                <div><label className="font-label text-xs uppercase tracking-widest text-outline block mb-2">Source Column</label><div className="bg-surface-container-low border-b-2 border-outline px-3 py-2 font-mono text-sm text-on-surface-variant">{form.sourceColumn || "Select from Raw Schema →"}</div></div>
                <div className="flex justify-end gap-4"><button type="button" onClick={resetForm} className="font-label text-sm uppercase tracking-widest text-on-surface px-4 py-2 border border-outline-variant/15 hover:bg-surface-container transition-colors">Cancel</button><button type="button" onClick={handleSave} className="bg-primary text-on-primary font-label text-sm uppercase tracking-widest px-6 py-2 shadow-[2px_2px_0px_0px_rgba(25,28,29,1)]">{editingId ? "Update" : "Save"} Column</button></div>
              </div>
            )}
          </div>

          {/* Mapped Entities */}
          <div className="bg-surface-container-lowest p-6 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.15)]">
            <h3 className="font-headline font-bold text-lg tracking-tight uppercase mb-6 border-b border-surface-container-high pb-4">Mapped Business Entities</h3>
            <div className="flex flex-col gap-4">
              {mappings.map((m) => {
                const isMeasure = m.entityType === "measure";
                return (
                  <div key={m.id} className={`flex items-center justify-between p-4 group ${isMeasure ? "bg-surface-container-lowest border border-outline-variant/30 shadow-[2px_2px_0px_0px_rgba(196,197,216,0.4)]" : "bg-surface-container-low hover:bg-surface-container"}`}>
                    <div className="flex items-center gap-4">
                      <div className={`w-10 h-10 flex items-center justify-center border ${isMeasure ? "bg-primary-container/10 border-primary-container/30" : "bg-surface border-outline-variant/30"}`}>
                        <Icon name={isMeasure ? "functions" : "calendar_month"} size={20} className={isMeasure ? "text-primary" : "text-outline"} />
                      </div>
                      <div>
                        <div className={`font-headline font-bold text-md ${isMeasure ? "text-primary" : ""}`}>{m.businessName}</div>
                        <div className="font-label text-xs uppercase tracking-widest text-outline">{m.sqlExpression || m.sourceColumn}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-6">
                      <span className={`font-label text-xs uppercase tracking-widest px-2 py-1 ${isMeasure ? "bg-primary/10 text-primary" : "bg-surface-container-high"}`}>{m.entityType}</span>
                      <button type="button" onClick={() => handleEdit(m)} className={`transition-colors ${isMeasure ? "text-primary" : "text-outline hover:text-primary opacity-0 group-hover:opacity-100"}`}><Icon name="edit" size={20} /></button>
                      <button type="button" onClick={() => handleDelete(m.id)} className="text-outline hover:text-error opacity-0 group-hover:opacity-100 transition-colors"><Icon name="delete" size={20} /></button>
                    </div>
                  </div>
                );
              })}
              {mappings.length === 0 && (
                <div className="border-2 border-dashed border-outline-variant/30 p-10 text-center">
                  <Icon name="schema" size={40} className="text-on-surface-variant/40 mb-3 mx-auto" />
                  <p className="font-body text-on-surface-variant">No mapped entities yet. Select a column from the Raw Schema panel.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
