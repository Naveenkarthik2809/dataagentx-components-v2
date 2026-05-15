"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { Icon } from "@/components/ui/icon";
import {
  useSemanticModelStore,
  type MappedEntity,
  type GovernanceTag,
  type SemanticTable,
  type ColumnMasking,
} from "@/stores/semantic-model-store";
import { SemanticWizardStepper } from "@/components/semantic-architect/semantic-wizard-stepper";
import {
  DATA_TYPES,
  RETENTION_OPTIONS,
  ACCESS_LEVELS,
  GOV_TAGS,
  MASKING_PATTERNS_UI,
  MOCK_DATA_TYPES_UI,
  COLUMN_ICONS,
  getColumnIcon,
} from "@/lib/semantic-architect/constants";
import { validateMapping } from "@/lib/semantic-architect/validators";

const MASKING_PATTERNS = MASKING_PATTERNS_UI;
const MOCK_DATA_TYPES = MOCK_DATA_TYPES_UI;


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

const emptyMaskingForm = { column: "", entity: "", dataType: "", pattern: "", exemptRoles: "", enabled: true };

export default function SemanticWizardMappingPage() {
  const wizardModelId = useSemanticModelStore((s) => s.wizardModelId);
  const wizardActive = useSemanticModelStore((s) => s.wizardActive);
  const wizardModelName = useSemanticModelStore((s) => s.wizardModelName);
  const id = wizardModelId ?? "";

  const data = useSemanticModelStore((s) => s.data);
  const setSelected = useSemanticModelStore((s) => s.setSelected);
  const selectedItem = useSemanticModelStore((s) => s.selectedItem);
  const ensureWizardModel = useSemanticModelStore((s) => s.ensureWizardModel);
  const modelMappings = useSemanticModelStore((s) => s.modelMappings);
  const modelTables = useSemanticModelStore((s) => s.modelTables);
  const addMapping = useSemanticModelStore((s) => s.addMapping);
  const updateMapping = useSemanticModelStore((s) => s.updateMapping);
  const removeMapping = useSemanticModelStore((s) => s.removeMapping);
  const wizardStepSaving = useSemanticModelStore((s) => s.wizardStepSaving);
  const wizardStepSaveError = useSemanticModelStore((s) => s.wizardStepSaveError);
  const modelMasking = useSemanticModelStore((s) => s.modelMasking);
  const addMasking = useSemanticModelStore((s) => s.addMasking);
  const updateMasking = useSemanticModelStore((s) => s.updateMasking);
  const removeMasking = useSemanticModelStore((s) => s.removeMasking);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  const [mappingEditorOpen, setMappingEditorOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"visual" | "sql" | "ai">("visual");
  const [schemaSearch, setSchemaSearch] = useState("");
  const [selectedTable, setSelectedTable] = useState<string | null>(null);
  /** Custom columns added per table: { tableName: ["col_name", ...] } */
  const [customColumns, setCustomColumns] = useState<Record<string, string[]>>({});
  /** The index of the custom column currently being edited (in the form) */
  const [editingCustomCol, setEditingCustomCol] = useState<{ table: string; index: number } | null>(null);
  const [maskingForm, setMaskingForm] = useState(emptyMaskingForm);
  const [editingMaskingId, setEditingMaskingId] = useState<string | null>(null);
  const [showMaskingForm, setShowMaskingForm] = useState(false);
  const [maskingSearch, setMaskingSearch] = useState("");
  /** Track which columns are enabled/disabled: key is "table.column" */
  const [columnEnabled, setColumnEnabled] = useState<Record<string, boolean>>({});
  /** Track inline add state per table */
  const [addingColumnForTable, setAddingColumnForTable] = useState<string | null>(null);
  const [newColumnName, setNewColumnName] = useState("");

  useEffect(() => {
    if (!wizardActive || !id) return;
    ensureWizardModel();
    const model = useSemanticModelStore.getState().data.find((m) => m.id === id);
    if (model) setSelected(model);
  }, [id, wizardActive, ensureWizardModel, setSelected]);

  const model = selectedItem;
  const mappings: MappedEntity[] = modelMappings[id] ?? [];
  const tables: SemanticTable[] = modelTables[id] ?? [];

  // Build schema from saved tables (use stored columns from Step 1)
  const baseSchema = useMemo(() => {
    if (tables.length === 0) return [];
    return tables.map((t) => ({
      table: t.name,
      columns: t.columns && t.columns.length > 0
        ? t.columns
        : ["id", "name", "status", "created_at"].map((c) => `${t.name}_${c}`),
    }));
  }, [tables]);

  const entityNames = useMemo(() => baseSchema.map((t) => t.table), [baseSchema]);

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

  const maskingRules: ColumnMasking[] = modelMasking[id] ?? [];
  const filteredMasking = maskingRules.filter((m) =>
    `${m.entity}.${m.column}`.toLowerCase().includes(maskingSearch.toLowerCase()),
  );

  const resetForm = useCallback(() => {
    setForm(emptyForm);
    setEditingId(null);
    setEditingCustomCol(null);
    setMappingEditorOpen(false);
    setValidationErrors({});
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
  }, []);

  const handleSave = useCallback(() => {
    // Build a MappedEntity from the form for validation
    const entityToValidate: MappedEntity = {
      id: editingId ?? `sm-mapping-${Date.now()}`,
      businessName: form.businessName,
      dataType: form.dataType,
      sqlExpression: form.sqlExpression,
      sourceColumn: form.sourceColumn,
      entityType: form.entityType,
      governanceTags: form.governanceTags,
      retentionPolicy: form.retentionPolicy,
      accessLevel: form.accessLevel,
    };

    const result = validateMapping(entityToValidate);
    if (!result.valid) {
      setValidationErrors(result.errors);
      return;
    }

    setValidationErrors({});
    if (editingId) {
      updateMapping(id, editingId, { ...form });
    } else {
      addMapping(id, entityToValidate);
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
    setMappingEditorOpen(true);

    // If a saved mapping exists for this column, pre-fill the form for editing
    const existing = mappings.find((m) => m.sourceColumn === fullCol);
    if (existing) {
      setEditingId(existing.id);
      setForm({
        businessName: existing.businessName,
        dataType: existing.dataType,
        sqlExpression: existing.sqlExpression,
        sourceColumn: fullCol,
        entityType: existing.entityType,
        governanceTags: [...(existing.governanceTags ?? [])],
        retentionPolicy: existing.retentionPolicy,
        accessLevel: existing.accessLevel,
      });
    } else {
      setEditingId(null);
      setForm((prev) => ({
        ...prev,
        sourceColumn: fullCol,
        businessName: prev.businessName || col.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
      }));
    }
  };

  const handleAddCustomColumn = () => {
    const targetTable = selectedTable || (schema.length > 0 ? schema[0].table : "custom");
    const colName = `new_column_${Date.now() % 10000}`;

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
    setMappingEditorOpen(true);
  };

  /** Sidebar-only: adds a custom column to the schema WITHOUT opening the mapping form */
  const handleAddCustomColumnOnly = () => {
    const targetTable = selectedTable || (schema.length > 0 ? schema[0].table : "custom");
    const colName = `new_column_${Date.now() % 10000}`;
    setCustomColumns((prev) => ({
      ...prev,
      [targetTable]: [...(prev[targetTable] ?? []), colName],
    }));
    // Column appears in the schema panel — user can click it to start mapping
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

  const toggleColumnEnabled = (table: string, col: string) => {
    const key = `${table}.${col}`;
    // If no explicit override yet, derive initial state from mappings, then flip it
    const currentlyEnabled = isColumnEnabled(table, col);
    setColumnEnabled((prev) => ({ ...prev, [key]: !currentlyEnabled }));
  };

  const isColumnEnabled = (table: string, col: string) => {
    const key = `${table}.${col}`;
    // Explicit user toggle takes precedence
    if (key in columnEnabled) return columnEnabled[key];
    // Otherwise derive from saved mappings: a column with a mapping is enabled
    return mappings.some((m) => m.sourceColumn === key);
  };

  const handleInlineAddColumn = (table: string) => {
    if (!newColumnName.trim()) return;
    const cleanName = newColumnName.toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "");
    if (!cleanName) return;
    setCustomColumns((prev) => ({
      ...prev,
      [table]: [...(prev[table] ?? []), cleanName],
    }));
    setNewColumnName("");
    setAddingColumnForTable(null);
  };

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
      enabled: masking.enabled ?? true,
    });
    setShowMaskingForm(true);
  }, []);

  const handleSaveMasking = useCallback(() => {
    if (!maskingForm.column.trim() || !maskingForm.entity.trim()) return;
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

  // SQL expression line count for line numbers
  const sqlLines = (form.sqlExpression || "\n\n\n").split("\n");

  if (!model) return <div className="p-8 text-on-surface-variant">Loading...</div>;

  return (
    <div className="flex flex-col h-[calc(100vh-var(--topbar-height))] overflow-hidden -mx-[var(--content-padding)] -mb-[var(--content-padding)]">
      <div className="shrink-0">
        <SemanticWizardStepper currentStep={2} />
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

      {/* Saving overlay indicator */}
      {wizardStepSaving && (
        <div className="px-8 py-2 bg-primary/5 border-b border-primary/20 flex items-center gap-2">
          <Icon name="sync" size={16} className="text-primary animate-spin shrink-0" />
          <p className="font-body text-sm text-primary">Saving mappings…</p>
        </div>
      )}

      <div className="flex-1 flex overflow-hidden">
        {/* Left Panel: Raw Schema */}
        <aside className="w-64 border-r border-outline-variant/15 bg-surface-container-lowest flex flex-col overflow-y-auto shrink-0">
          <div className="px-4 pt-2 pb-3 border-b border-outline-variant/15 sticky top-0 bg-surface-container-lowest z-10">
            <h2 className="font-headline text-base font-bold text-on-surface">Raw Schema</h2>
          </div>
          <div className="p-4">
            <div className="relative mb-6">
              <Icon name="search" size={18} className="absolute left-3 top-2.5 text-outline" />
              <input type="text" value={schemaSearch} onChange={(e) => setSchemaSearch(e.target.value)}
                placeholder="Search columns..."
                className="w-full bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary pl-10 pr-3 py-2 font-body text-sm outline-none transition-colors placeholder:text-outline" />
            </div>

            <div className="overflow-y-auto max-h-[calc(100vh-260px)]">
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
                      const enabled = isColumnEnabled(tbl.table, col);
                      return (
                        <li key={col}
                          onClick={() => !isEditingThis && handleColumnClick(tbl.table, col)}
                          onDoubleClick={(e) => {
                            if (!isCustom) return;
                            e.stopPropagation();
                            const idx = (customColumns[tbl.table] ?? []).indexOf(col);
                            if (idx !== -1) setEditingCustomCol({ table: tbl.table, index: idx });
                          }}
                          title={isCustom && !isEditingThis ? "Double-click to rename" : undefined}
                          className={`flex items-center gap-2 p-1.5 transition-colors border-l-2 min-w-0 group/col ${
                            isEditingThis ? "cursor-text" : "cursor-pointer"
                          } ${
                            isActive
                              ? "bg-surface-container border-primary"
                              : enabled
                                ? "bg-[#d7f7e0] border-outline hover:bg-[#c7f0d2] hover:border-outline"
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
                              onBlur={() => setEditingCustomCol(null)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === "Escape") {
                                  e.preventDefault();
                                  setEditingCustomCol(null);
                                }
                              }}
                              autoFocus
                              className="font-body text-xs bg-surface-container-low border-0 border-b border-primary px-1 py-0.5 outline-none w-full min-w-0"
                            />
                          ) : (
                            <span className={`font-body text-xs truncate flex-1 ${isActive ? "font-bold text-on-surface" : "text-on-surface-variant"}`}>
                              {col}
                              {isCustom && <span className="text-tertiary ml-1">*</span>}
                            </span>
                          )}
                          {isCustom && !isEditingThis && (
                            <div className="flex items-center gap-1 opacity-0 group-hover/col:opacity-100 transition-opacity shrink-0">
                              <Icon name="edit" size={11} className="text-outline" />
                              <button type="button"
                                onClick={(e) => { e.stopPropagation(); handleDeleteCustomCol(tbl.table, col); }}
                                className="text-outline hover:text-error transition-colors">
                                <Icon name="close" size={12} />
                              </button>
                            </div>
                          )}
                        </li>
                      );
                    })}
                    {/* Inline Add row */}
                    {addingColumnForTable === tbl.table ? (
                      <li className="flex items-center gap-2 p-1.5 border-l-2 border-transparent">
                        <Icon name="add" size={14} className="shrink-0 text-on-surface-variant" />
                        <input
                          type="text"
                          value={newColumnName}
                          onChange={(e) => setNewColumnName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") handleInlineAddColumn(tbl.table);
                            if (e.key === "Escape") { setAddingColumnForTable(null); setNewColumnName(""); }
                          }}
                          placeholder="Column name…"
                          autoFocus
                          className="min-w-0 flex-1 border-b border-outline-variant bg-transparent font-body text-xs text-on-surface focus:border-primary focus:outline-none"
                        />
                        <button type="button" onClick={() => handleInlineAddColumn(tbl.table)}
                          disabled={!newColumnName.trim()}
                          className="shrink-0 p-0.5 text-primary disabled:opacity-50" aria-label="Confirm add column">
                          <Icon name="check" size={14} />
                        </button>
                        <button type="button" onClick={() => { setAddingColumnForTable(null); setNewColumnName(""); }}
                          className="shrink-0 p-0.5 text-on-surface-variant hover:text-on-surface" aria-label="Cancel add column">
                          <Icon name="close" size={14} />
                        </button>
                      </li>
                    ) : (
                      <li>
                        <button
                          type="button"
                          onClick={() => { setAddingColumnForTable(tbl.table); setNewColumnName(""); }}
                          className="flex items-center gap-2 p-1.5 w-full text-on-surface-variant hover:bg-surface-container transition-colors border-l-2 border-transparent cursor-pointer"
                        >
                          <Icon name="add" size={14} />
                          <span className="font-body text-xs">Add</span>
                        </button>
                      </li>
                    )}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </aside>

        {/* Right Content */}
        <div className="flex-1 overflow-y-auto">
          {!form.sourceColumn && !editingId && !mappingEditorOpen ? (
            <div className="p-6 flex flex-col gap-6">
              {/* Header row */}
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-headline text-xl font-bold text-on-surface">
                    {mappings.length > 0 ? "Attribute Definitions" : "No mappings yet"}
                  </h2>
                  {mappings.length > 0 && (
                    <p className="font-body text-sm text-on-surface-variant mt-0.5">
                      {mappings.length} attribute{mappings.length !== 1 ? "s" : ""} defined — click any row to edit, or add a new mapping.
                    </p>
                  )}
                  {mappings.length === 0 && (
                    <p className="font-body text-sm text-on-surface-variant mt-0.5">
                      Click a column in the schema panel on the left, or add a new mapping below.
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setMappingEditorOpen(true)}
                  className="flex items-center gap-2 px-5 py-2.5 bg-primary text-on-primary font-label text-sm uppercase tracking-wider shadow-[3px_3px_0px_0px_rgba(196,197,216,0.4)] hover:shadow-none hover:translate-x-0.5 hover:translate-y-0.5 transition-all shrink-0"
                >
                  <Icon name="add" size={16} /> Add Mapping
                </button>
              </div>

              {/* Existing mappings table */}
              {mappings.length > 0 && (
                <div className="border border-outline-variant/15 overflow-hidden">
                  <table className="w-full">
                    <thead>
                      <tr className="bg-surface-container-low border-b border-outline-variant/15">
                        <th className="text-left p-3 font-label text-xs uppercase tracking-widest text-on-surface-variant">Source Column</th>
                        <th className="text-left p-3 font-label text-xs uppercase tracking-widest text-on-surface-variant">Business Name</th>
                        <th className="text-left p-3 font-label text-xs uppercase tracking-widest text-on-surface-variant">Data Type</th>
                        <th className="text-left p-3 font-label text-xs uppercase tracking-widest text-on-surface-variant">Type</th>
                        <th className="text-left p-3 font-label text-xs uppercase tracking-widest text-on-surface-variant">Governance</th>
                        <th className="p-3 font-label text-xs uppercase tracking-widest text-on-surface-variant text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {mappings.map((m, idx) => (
                        <tr
                          key={m.id}
                          className={`border-b border-outline-variant/10 hover:bg-surface-container-low transition-colors cursor-pointer ${idx % 2 === 1 ? "bg-surface-container-low/40" : ""}`}
                          onClick={() => {
                            setEditingId(m.id);
                            setForm({
                              businessName: m.businessName,
                              dataType: m.dataType,
                              sqlExpression: m.sqlExpression,
                              sourceColumn: m.sourceColumn,
                              entityType: m.entityType,
                              governanceTags: m.governanceTags,
                              retentionPolicy: m.retentionPolicy,
                              accessLevel: m.accessLevel,
                            });
                            setMappingEditorOpen(true);
                          }}
                        >
                          <td className="p-3 font-mono text-xs text-primary">{m.sourceColumn}</td>
                          <td className="p-3 font-semibold text-sm text-on-surface">{m.businessName}</td>
                          <td className="p-3 font-body text-sm text-on-surface-variant">{m.dataType}</td>
                          <td className="p-3">
                            <span className={`px-2 py-0.5 font-label text-[9px] uppercase tracking-widest ${m.entityType === "dimension" ? "bg-blue-100 text-blue-700" : "bg-amber-100 text-amber-700"}`}>
                              {m.entityType}
                            </span>
                          </td>
                          <td className="p-3">
                            <div className="flex gap-1 flex-wrap">
                              {(m.governanceTags ?? []).map((tag) => (
                                <span key={tag} className="px-1.5 py-0.5 bg-error/10 text-error font-label text-[8px] uppercase tracking-widest">
                                  {tag}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="p-3 text-right">
                            <div className="flex gap-1 justify-end" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(m.id);
                                  setForm({
                                    businessName: m.businessName,
                                    dataType: m.dataType,
                                    sqlExpression: m.sqlExpression,
                                    sourceColumn: m.sourceColumn,
                                    entityType: m.entityType,
                                    governanceTags: m.governanceTags,
                                    retentionPolicy: m.retentionPolicy,
                                    accessLevel: m.accessLevel,
                                  });
                                  setMappingEditorOpen(true);
                                }}
                                className="text-on-surface-variant hover:text-primary p-1 transition-colors"
                              >
                                <Icon name="edit" size={15} />
                              </button>
                              <button
                                type="button"
                                onClick={() => removeMapping(id, m.id)}
                                className="text-on-surface-variant hover:text-error p-1 transition-colors"
                              >
                                <Icon name="delete" size={15} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
          <div className="p-[5px] w-full flex flex-col gap-3">

            {/* Enable/Disable toggle */}
            {form.sourceColumn && (
              <div className="flex items-center justify-end gap-3 px-2">
                <span className="font-label text-xs uppercase tracking-widest text-on-surface-variant">
                  {isColumnEnabled(form.sourceColumn.split(".")[0], form.sourceColumn.split(".").slice(1).join(".")) ? "Enabled" : "Disabled"}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const parts = form.sourceColumn.split(".");
                    const table = parts[0];
                    const col = parts.slice(1).join(".");
                    toggleColumnEnabled(table, col);
                  }}
                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                    isColumnEnabled(form.sourceColumn.split(".")[0], form.sourceColumn.split(".").slice(1).join("."))
                      ? "bg-green-500"
                      : "bg-on-surface-variant/40"
                  }`}
                  aria-label="Toggle column enabled"
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                      isColumnEnabled(form.sourceColumn.split(".")[0], form.sourceColumn.split(".").slice(1).join("."))
                        ? "translate-x-[18px]"
                        : "translate-x-[3px]"
                    }`}
                  />
                </button>
              </div>
            )}

            {/* Editor + Mapped List */}
            <div className="flex flex-col gap-6">
              {/* Editor Card */}
              <div className="bg-surface-container-lowest shadow-[8px_8px_0px_0px_rgba(196,197,216,0.4)] flex flex-col border border-outline-variant/15">
                {/* Tab bar — top right */}
                <div className="flex items-center border-b border-outline-variant/15 px-4">
                  <div className="flex items-center gap-2 flex-1 py-3">
                    <Icon name="schema" size={16} className="text-primary" />
                    <span className="font-label text-xs uppercase tracking-widest text-on-surface">
                      {editingId ? "Editing Column" : form.sourceColumn ? form.sourceColumn : "New Mapping"}
                    </span>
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

                <div className="p-6 flex flex-col gap-10">

                  {/* AI tab panel */}
                  {activeTab === "ai" && (
                    <div className="bg-surface-container-low border border-outline-variant/15 p-6 flex flex-col gap-4">
                      <div className="flex items-center gap-2">
                        <Icon name="auto_awesome" size={18} className="text-primary" />
                        <h4 className="font-label text-sm uppercase tracking-widest text-on-surface">AI Assistant</h4>
                      </div>
                      <p className="font-body text-sm text-on-surface-variant">Describe the mapping you want and let AI generate the SQL expression and properties.</p>
                      <textarea placeholder="e.g. Map the email column as a PII-tagged dimension with partial masking..."
                        className="w-full bg-surface-container-lowest border-b-2 border-outline focus:border-primary font-body text-sm p-3 outline-none min-h-[120px] resize-none transition-colors" />
                      <button type="button" className="self-start flex items-center gap-2 px-4 py-2 bg-primary text-on-primary font-label text-xs uppercase tracking-wider">
                        <Icon name="auto_awesome" size={14} /> Generate
                      </button>
                    </div>
                  )}

                  {/* SQL tab: focused expression editor */}
                  {activeTab === "sql" && (
                    <div>
                      <label className="font-label text-xs uppercase tracking-widest text-outline mb-2 flex justify-between">
                        <span>SQL Expression</span>
                        <span className="text-primary cursor-pointer hover:underline">Format Code</span>
                      </label>
                      <div className="bg-surface border border-outline-variant/30 relative flex">
                        <div className="text-outline/50 select-none flex flex-col text-right w-8 border-r border-outline-variant/30 py-4 pr-2 font-mono text-sm shrink-0">
                          {(form.sqlExpression || "\n\n\n\n\n\n\n\n").split("\n").map((_, i) => <span key={i}>{i + 1}</span>)}
                        </div>
                        <textarea value={form.sqlExpression}
                          onChange={(e) => setForm((p) => ({ ...p, sqlExpression: e.target.value }))}
                          placeholder={"SUM(\n  table.column - COALESCE(table.discount, 0)\n)"}
                          className="flex-1 bg-transparent font-mono text-sm p-4 outline-none text-on-surface-variant resize-none min-h-[320px]" />
                      </div>
                    </div>
                  )}

                  {/* Visual tab: full form */}
                  {activeTab === "visual" && <div>
                    <div className="flex items-center gap-2 mb-4">
                      <Icon name="code" size={18} className="text-primary" />
                      <h3 className="font-label text-sm uppercase tracking-widest text-on-surface">Custom Calculation</h3>
                    </div>
                    <div className="flex flex-col gap-6">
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
                        <label className="font-label text-xs uppercase tracking-widest text-outline block mb-2">Attribute Definition</label>
                        <input type="text" value={form.businessName}
                          onChange={(e) => setForm((p) => ({ ...p, businessName: e.target.value }))}
                          placeholder="e.g. Net Revenue"
                          className={`w-full bg-surface-container-low border-0 border-b-2 ${validationErrors.businessName ? "border-error" : "border-outline"} focus:border-primary px-3 py-2 font-headline text-lg font-bold outline-none transition-colors`} />
                        {validationErrors.businessName && (
                          <p className="mt-1 font-body text-xs text-error">{validationErrors.businessName}</p>
                        )}
                      </div>
                      <div>
                        <label className="font-label text-xs uppercase tracking-widest text-outline block mb-2">Data Type</label>
                        <select value={form.dataType}
                          onChange={(e) => setForm((p) => ({ ...p, dataType: e.target.value }))}
                          className={`w-full bg-surface-container-low border-0 border-b-2 ${validationErrors.dataType ? "border-error" : "border-outline"} focus:border-primary px-3 py-2 font-body text-sm outline-none transition-colors appearance-none`}>
                          {DATA_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                        </select>
                        {validationErrors.dataType && (
                          <p className="mt-1 font-body text-xs text-error">{validationErrors.dataType}</p>
                        )}
                      </div>
                    </div>

                    {/* SQL Expression with line numbers */}
                    <div>
                      <label className="font-label text-xs uppercase tracking-widest text-outline mb-2 flex justify-between">
                        <span>SQL Expression</span>
                        <span className="text-primary cursor-pointer hover:underline">Format Code</span>
                      </label>
                      <div className={`bg-surface border ${validationErrors.sqlExpression ? "border-error" : "border-outline-variant/30"} min-h-[160px] relative flex`}>
                        {/* Line numbers */}
                        <div className="text-outline/50 select-none flex flex-col text-right w-8 border-r border-outline-variant/30 py-4 pr-2 font-mono text-sm shrink-0">
                          {sqlLines.map((_, i) => <span key={i}>{i + 1}</span>)}
                        </div>
                        <textarea value={form.sqlExpression}
                          onChange={(e) => setForm((p) => ({ ...p, sqlExpression: e.target.value }))}
                          placeholder={"SUM(\n  table.column - COALESCE(table.discount, 0)\n)"}
                          className="flex-1 bg-transparent font-mono text-sm p-4 outline-none text-on-surface-variant resize-none min-h-[160px]" />
                      </div>
                      {validationErrors.sqlExpression && (
                        <p className="mt-1 font-body text-xs text-error">{validationErrors.sqlExpression}</p>
                      )}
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
                      {validationErrors.entityType && (
                        <p className="mt-1 font-body text-xs text-error">{validationErrors.entityType}</p>
                      )}
                    </div>
                  </div>

                  <div className="border-t border-surface-container-high pt-6">
                    <div className="flex items-center gap-2 mb-4">
                      <Icon name="settings_ethernet" size={18} className="text-primary" />
                      <h3 className="font-label text-sm uppercase tracking-widest text-on-surface">Properties</h3>
                    </div>
                    <div className="flex flex-col gap-6">
                    <div className="grid grid-cols-2 gap-6">
                      <div>
                        <label className="font-label text-xs uppercase tracking-widest text-outline block mb-2">Attribute Definition</label>
                        <input type="text" value={form.businessName}
                          onChange={(e) => setForm((p) => ({ ...p, businessName: e.target.value }))}
                          className={`w-full bg-surface-container-low border-0 border-b-2 ${validationErrors.businessName ? "border-error" : "border-outline"} focus:border-primary px-3 py-2 font-headline text-lg font-bold outline-none transition-colors`} />
                        {validationErrors.businessName && (
                          <p className="mt-1 font-body text-xs text-error">{validationErrors.businessName}</p>
                        )}
                      </div>
                      <div>
                        <label className="font-label text-xs uppercase tracking-widest text-outline block mb-2">Data Type</label>
                        <select value={form.dataType}
                          onChange={(e) => setForm((p) => ({ ...p, dataType: e.target.value }))}
                          className={`w-full bg-surface-container-low border-0 border-b-2 ${validationErrors.dataType ? "border-error" : "border-outline"} focus:border-primary px-3 py-2 font-body text-sm outline-none transition-colors appearance-none`}>
                          {DATA_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                        </select>
                        {validationErrors.dataType && (
                          <p className="mt-1 font-body text-xs text-error">{validationErrors.dataType}</p>
                        )}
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
                      {validationErrors.entityType && (
                        <p className="mt-1 font-body text-xs text-error">{validationErrors.entityType}</p>
                      )}
                    </div>
                  </div>
                  </div>

                  <div className="border-t border-surface-container-high pt-6">
                    <div className="flex items-center gap-2 mb-4">
                      <Icon name="gavel" size={18} className="text-primary" />
                      <h3 className="font-label text-sm uppercase tracking-widest text-on-surface">Governance</h3>
                    </div>
                    <div className="flex flex-col gap-6">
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
                        {validationErrors.governanceTags && (
                          <p className="mt-2 font-body text-xs text-error">{validationErrors.governanceTags}</p>
                        )}
                      </div>
                      <div className="flex flex-col gap-6">
                        <div>
                          <label className="font-label text-xs uppercase tracking-widest text-outline block mb-2">Retention Policy</label>
                          <select value={form.retentionPolicy}
                            onChange={(e) => setForm((p) => ({ ...p, retentionPolicy: e.target.value }))}
                            className={`w-full bg-surface-container-low border-0 border-b-2 ${validationErrors.retentionPolicy ? "border-error" : "border-outline"} focus:border-primary px-3 py-2 font-body text-sm outline-none transition-colors appearance-none`}>
                            {RETENTION_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                          </select>
                          {validationErrors.retentionPolicy && (
                            <p className="mt-1 font-body text-xs text-error">{validationErrors.retentionPolicy}</p>
                          )}
                        </div>
                        <div>
                          <label className="font-label text-xs uppercase tracking-widest text-outline block mb-2">Access Level</label>
                          <select value={form.accessLevel}
                            onChange={(e) => setForm((p) => ({ ...p, accessLevel: e.target.value }))}
                            className={`w-full bg-surface-container-low border-0 border-b-2 ${validationErrors.accessLevel ? "border-error" : "border-outline"} focus:border-primary px-3 py-2 font-body text-sm outline-none transition-colors appearance-none`}>
                            {ACCESS_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
                          </select>
                          {validationErrors.accessLevel && (
                            <p className="mt-1 font-body text-xs text-error">{validationErrors.accessLevel}</p>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-outline-variant/15 pt-6">
                      <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2">
                          <Icon name="visibility_off" size={18} className="text-primary" />
                          <h4 className="font-label text-sm uppercase tracking-widest text-on-surface">Column Masking</h4>
                        </div>
                        <button
                          type="button"
                          onClick={() => { resetMaskingForm(); setShowMaskingForm(true); }}
                          className="px-3 py-1.5 border border-outline-variant/30 text-on-surface font-label text-xs uppercase tracking-widest hover:bg-surface-container transition-colors"
                        >
                          Add Masking
                        </button>
                      </div>

                      <div className="flex items-center gap-3 mb-4">
                        <div className="relative flex-1">
                          <Icon name="search" size={16} className="absolute left-2 top-1/2 -translate-y-1/2 text-on-surface-variant" />
                          <input
                            type="text"
                            value={maskingSearch}
                            onChange={(e) => setMaskingSearch(e.target.value)}
                            placeholder="Search columns..."
                            className="w-full bg-surface-container-low border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm pl-8 pr-2 py-2 outline-none transition-colors"
                          />
                        </div>
                      </div>

                      {showMaskingForm && (
                        <div className="bg-surface-container-low border border-outline-variant/15 p-4 mb-4">
                          {/* Row 1: Entity → Column (entity-driven) → Data Type → Pattern → Exempt Roles */}
                          <div className="grid grid-cols-1 md:grid-cols-5 gap-3 mb-3">
                            {/* Entity first so the column select can populate */}
                            <div>
                              <label className="font-label text-xs uppercase tracking-widest text-on-surface-variant block mb-1">Entity</label>
                              <select
                                value={maskingForm.entity}
                                onChange={(e) => setMaskingForm((p) => ({ ...p, entity: e.target.value, column: "" }))}
                                className="w-full appearance-none bg-surface-container-lowest border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
                              >
                                <option value="">Select entity…</option>
                                {entityNames.map((e) => <option key={e} value={e}>{e}</option>)}
                              </select>
                            </div>
                            {/* Column — populated from the selected entity's columns */}
                            <div>
                              <label className="font-label text-xs uppercase tracking-widest text-on-surface-variant block mb-1">Column</label>
                              <select
                                value={maskingForm.column}
                                onChange={(e) => setMaskingForm((p) => ({ ...p, column: e.target.value }))}
                                disabled={!maskingForm.entity}
                                className="w-full appearance-none bg-surface-container-lowest border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors disabled:opacity-40"
                              >
                                <option value="">Select column…</option>
                                {(schema.find((t) => t.table === maskingForm.entity)?.columns ?? []).map((c) => (
                                  <option key={c} value={c}>{c}</option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="font-label text-xs uppercase tracking-widest text-on-surface-variant block mb-1">Data Type</label>
                              <select
                                value={maskingForm.dataType}
                                onChange={(e) => setMaskingForm((p) => ({ ...p, dataType: e.target.value }))}
                                className="w-full appearance-none bg-surface-container-lowest border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
                              >
                                <option value="">Type…</option>
                                {MOCK_DATA_TYPES.map((d) => <option key={d} value={d}>{d}</option>)}
                              </select>
                            </div>
                            <div>
                              <label className="font-label text-xs uppercase tracking-widest text-on-surface-variant block mb-1">Pattern</label>
                              <select
                                value={maskingForm.pattern}
                                onChange={(e) => setMaskingForm((p) => ({ ...p, pattern: e.target.value }))}
                                className="w-full appearance-none bg-surface-container-lowest border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
                              >
                                <option value="">Pattern…</option>
                                {MASKING_PATTERNS.map((p) => <option key={p} value={p}>{p}</option>)}
                              </select>
                            </div>
                            <div>
                              <label className="font-label text-xs uppercase tracking-widest text-on-surface-variant block mb-1">Exempt Roles</label>
                              <input
                                type="text"
                                value={maskingForm.exemptRoles}
                                onChange={(e) => setMaskingForm((p) => ({ ...p, exemptRoles: e.target.value }))}
                                className="w-full appearance-none bg-surface-container-lowest border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
                                placeholder="e.g. Admin, Analyst"
                              />
                            </div>
                          </div>
                          {/* Row 2: Enabled toggle + action buttons */}
                          <div className="flex items-center justify-between">
                            <button
                              type="button"
                              onClick={() => setMaskingForm((p) => ({ ...p, enabled: !p.enabled }))}
                              className="flex items-center gap-2 group"
                              aria-label="Toggle masking rule enabled"
                            >
                              <span
                                className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${maskingForm.enabled ? "bg-primary" : "bg-outline-variant"}`}
                              >
                                <span
                                  className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${maskingForm.enabled ? "translate-x-4" : "translate-x-0"}`}
                                />
                              </span>
                              <span className="font-label text-xs uppercase tracking-widest text-on-surface-variant">
                                {maskingForm.enabled ? "Enabled" : "Disabled"}
                              </span>
                            </button>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={handleSaveMasking}
                                className="bg-primary text-on-primary font-label text-sm uppercase tracking-widest font-bold px-5 py-2 shadow-[2px_2px_0px_0px_rgba(196,197,216,0.3)]"
                              >
                                {editingMaskingId ? "Update" : "Save"} Masking
                              </button>
                              <button
                                type="button"
                                onClick={resetMaskingForm}
                                className="border border-outline-variant/15 text-on-surface font-label text-sm uppercase tracking-widest px-4 py-2 hover:bg-surface-container-low transition-colors"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="overflow-x-auto border border-outline-variant/15">
                        <table className="w-full">
                          <thead>
                            <tr className="border-b border-outline-variant/15">
                              <th className="text-left p-3 font-label text-xs uppercase tracking-widest text-on-surface-variant">Entity.Column</th>
                              <th className="text-left p-3 font-label text-xs uppercase tracking-widest text-on-surface-variant">Data Type</th>
                              <th className="text-left p-3 font-label text-xs uppercase tracking-widest text-on-surface-variant">Masking Pattern</th>
                              <th className="text-left p-3 font-label text-xs uppercase tracking-widest text-on-surface-variant">Exempt Roles</th>
                              <th className="text-left p-3 font-label text-xs uppercase tracking-widest text-on-surface-variant">Enabled</th>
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
                                <td className="p-3 font-body text-sm text-on-surface-variant">{m.exemptRoles || "—"}</td>
                                <td className="p-3">
                                  <button
                                    type="button"
                                    onClick={() => updateMasking(id, m.id, { enabled: !(m.enabled ?? true) })}
                                    className="flex items-center"
                                    aria-label="Toggle enabled"
                                  >
                                    <span className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${(m.enabled ?? true) ? "bg-primary" : "bg-outline-variant"}`}>
                                      <span className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${(m.enabled ?? true) ? "translate-x-4" : "translate-x-0"}`} />
                                    </span>
                                  </button>
                                </td>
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
                    <div className="flex justify-end gap-4 pt-6 border-t border-outline-variant/15 mt-6">
                      <button
                        type="button"
                        onClick={resetForm}
                        className="px-6 py-2 border border-outline-variant bg-transparent text-on-surface font-label text-sm uppercase tracking-wider hover:bg-surface-container-low transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleSave}
                        className="px-8 py-2 bg-primary text-on-primary font-label text-sm uppercase tracking-wider shadow-[4px_4px_0px_0px_rgba(196,197,216,0.4)] hover:shadow-none hover:translate-x-1 hover:translate-y-1 active:translate-x-1 active:translate-y-1 transition-all"
                      >
                        {editingId ? "Update Column" : "Save Column"}
                      </button>
                    </div>
                  </div>
                  </div>
                  </div>}{/* end visual tab */}
                </div>
              </div>

              {/* Mapped Business Entities List — hidden */}
              {/* <div className="bg-surface-container-lowest p-6 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.15)] flex-1">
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
              </div> */}
            </div>
          </div>
          )}
        </div>
      </div>
    </div>
  );
}
