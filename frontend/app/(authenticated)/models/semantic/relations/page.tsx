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

// ── Constants ──────────────────────────────────────────────────────────────────
const CARDINALITY_CYCLE: Cardinality[] = ["1:1", "1:N", "N:1", "N:M"];

const JOIN_TYPES: { value: JoinType; label: string; icon: string; desc: string }[] = [
  { value: "inner", label: "Inner", icon: "join_inner", desc: "Only matching rows" },
  { value: "left",  label: "Left",  icon: "join_left",  desc: "All source rows" },
  { value: "right", label: "Right", icon: "join_right", desc: "All target rows" },
];

const emptyForm = {
  sourceEntity: "",
  targetEntity: "",
  cardinality: "1:N" as Cardinality,
  primaryKey: "",
  foreignKey: "",
  joinType: "inner" as JoinType,
};

// ── Column type helper ────────────────────────────────────────────────────────
function colType(col: string, idx: number) {
  if (idx === 0) return "PK";
  if (col.endsWith("_id")) return "FK";
  if (col.includes("date") || col.includes("_at")) return "DATE";
  return "TEXT";
}

// ── EntityColumn component ────────────────────────────────────────────────────
interface ColRowProps {
  col: { name: string; type: string };
  side: "source" | "target";
  isSelected: boolean;
  onClick: () => void;
}
function ColRow({ col, side, isSelected, onClick }: ColRowProps) {
  const isPK = col.type === "PK";
  const isFK = col.type === "FK";
  const isDate = col.type === "DATE";

  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full flex items-center gap-2 px-3 py-2 border-b border-outline-variant/10 transition-all text-left group relative
        ${isSelected
          ? "bg-primary/10 border-l-2 border-l-primary"
          : "hover:bg-surface-container-low"
        }`}
    >
      {/* Left indicator (target side) */}
      {side === "target" && isSelected && (
        <span className="absolute -left-2 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-primary ring-2 ring-primary/30" />
      )}

      {/* Column type icon */}
      {isPK ? (
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" className="shrink-0">
          <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"
            stroke="#f59e0b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : isFK ? (
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" className="shrink-0">
          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" stroke="#3b82f6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" stroke="#3b82f6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : isDate ? (
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" className="shrink-0">
          <rect x="3" y="4" width="18" height="18" rx="2" stroke="#38bdf8" strokeWidth="2" />
          <line x1="3" y1="10" x2="21" y2="10" stroke="#38bdf8" strokeWidth="2" />
        </svg>
      ) : (
        <div className="w-2 h-2 rounded-full border border-gray-300 shrink-0" />
      )}

      <span className={`font-mono text-xs flex-1 truncate ${
        isSelected ? "text-primary font-semibold" : isPK ? "text-amber-600 font-medium" : isFK ? "text-blue-600" : "text-gray-600"
      }`}>
        {col.name}
      </span>

      <span className={`font-mono text-[9px] font-bold shrink-0 ${
        isPK ? "text-amber-500" : isFK ? "text-blue-400" : "text-gray-300"
      }`}>
        {isPK ? "PK" : isFK ? "FK" : ""}
      </span>

      {/* Right indicator (source side) */}
      {side === "source" && isSelected && (
        <span className="absolute -right-2 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-primary ring-2 ring-primary/30" />
      )}
    </button>
  );
}

// ── EntityCard component ──────────────────────────────────────────────────────
interface EntityCardProps {
  side: "source" | "target";
  entityName: string;
  selectedCol: string;
  entities: string[];
  columns: { name: string; type: string }[];
  onSelectEntity: (name: string) => void;
  onSelectCol: (col: string) => void;
}
function EntityCard({ side, entityName, selectedCol, entities, columns, onSelectEntity, onSelectCol }: EntityCardProps) {
  const [open, setOpen] = useState(false);
  const isSource = side === "source";
  const accent = isSource ? "border-primary" : "border-secondary";
  const accentBg = isSource ? "bg-primary" : "bg-secondary";
  const accentText = isSource ? "text-primary" : "text-secondary";

  return (
    <div className={`flex-1 flex flex-col border-2 ${entityName ? accent : "border-outline-variant/30"} bg-white transition-all`}>
      {/* Side label — inline strip, never clipped */}
      <div className={`${accentBg} text-white px-3 py-1 font-label text-[9px] uppercase tracking-widest shrink-0`}>
        {isSource ? "Source Entity" : "Target Entity"}
      </div>

      {/* Entity selector header */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="w-full flex items-center gap-3 px-4 py-3 bg-gray-50 border-b border-outline-variant/15 hover:bg-gray-100 transition-colors"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className={`shrink-0 ${accentText}`}>
            <rect x="3" y="3" width="18" height="18" rx="1" stroke="currentColor" strokeWidth="2" fill="none" />
            <line x1="3" y1="9" x2="21" y2="9" stroke="currentColor" strokeWidth="2" />
            <line x1="3" y1="15" x2="21" y2="15" stroke="currentColor" strokeWidth="2" />
            <line x1="9" y1="9" x2="9" y2="21" stroke="currentColor" strokeWidth="2" />
          </svg>
          <span className={`font-bold text-sm flex-1 text-left ${entityName ? "text-gray-900" : "text-gray-400"}`}>
            {entityName || "Select entity…"}
          </span>
          <Icon name={open ? "expand_less" : "expand_more"} size={16} className="text-gray-400 shrink-0" />
        </button>

        {/* Dropdown */}
        {open && (
          <div className="absolute top-full left-0 right-0 bg-white border border-outline-variant/30 shadow-lg z-30 max-h-48 overflow-y-auto">
            {entities.map((e) => (
              <button
                key={e}
                type="button"
                onClick={() => { onSelectEntity(e); setOpen(false); }}
                className={`w-full text-left px-4 py-2.5 font-mono text-xs hover:bg-primary/5 transition-colors ${e === entityName ? "bg-primary/10 text-primary font-bold" : "text-gray-700"}`}
              >
                {e}
              </button>
            ))}
            {entities.length === 0 && (
              <div className="px-4 py-3 text-xs text-gray-400">No entities — complete Step 1 first</div>
            )}
          </div>
        )}
      </div>

      {/* Columns */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden">
        {entityName && columns.length > 0 ? (
          <div className="flex flex-col">
            <div className="px-3 py-1.5 bg-gray-50 border-b border-outline-variant/10 font-label text-[9px] uppercase tracking-widest text-gray-400 flex items-center justify-between">
              <span>{columns.length} columns</span>
              <span className={`${accentText} text-[9px]`}>click to set {isSource ? "PK" : "FK"}</span>
            </div>
            {columns.map((col) => (
              <ColRow
                key={col.name}
                col={col}
                side={side}
                isSelected={selectedCol === col.name}
                onClick={() => onSelectCol(selectedCol === col.name ? "" : col.name)}
              />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-12 text-center px-4">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" className="text-gray-200 mb-3">
              <rect x="3" y="3" width="18" height="18" rx="1" stroke="currentColor" strokeWidth="1.5" fill="none" />
              <line x1="3" y1="9" x2="21" y2="9" stroke="currentColor" strokeWidth="1.5" />
              <line x1="3" y1="15" x2="21" y2="15" stroke="currentColor" strokeWidth="1.5" />
              <line x1="9" y1="9" x2="9" y2="21" stroke="currentColor" strokeWidth="1.5" />
            </svg>
            <p className="text-gray-300 text-xs">
              {entityName ? "No columns found" : "Select an entity above"}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

// ── ConnectorPanel component ──────────────────────────────────────────────────
interface ConnectorPanelProps {
  cardinality: Cardinality;
  joinType: JoinType;
  primaryKey: string;
  foreignKey: string;
  sourceName: string;
  targetName: string;
  onCycleCardinality: () => void;
  onSetJoinType: (jt: JoinType) => void;
}
function ConnectorPanel({ cardinality, joinType, primaryKey, foreignKey, sourceName, targetName, onCycleCardinality, onSetJoinType }: ConnectorPanelProps) {
  const hasMapping = primaryKey && foreignKey;
  const [parts0, parts1] = cardinality.split(":") as [string, string];

  return (
    <div className="flex flex-col items-center justify-center gap-3 shrink-0 w-44 px-2 relative select-none">
      {/* Key mapping display */}
      <div className="w-full text-center">
        {hasMapping ? (
          <div className="flex items-center justify-center gap-1 text-[10px] font-mono">
            <span className="bg-primary/10 text-primary px-1.5 py-0.5 border border-primary/20 truncate max-w-[56px]" title={primaryKey}>{primaryKey}</span>
            <span className="text-gray-400">→</span>
            <span className="bg-secondary/10 text-secondary px-1.5 py-0.5 border border-secondary/20 truncate max-w-[56px]" title={foreignKey}>{foreignKey}</span>
          </div>
        ) : (
          <p className="text-[9px] text-gray-400 uppercase tracking-wider">
            {!primaryKey && !foreignKey ? "Click columns to map keys" : !primaryKey ? "Pick source key" : "Pick target key"}
          </p>
        )}
      </div>

      {/* Horizontal line + cardinality badge */}
      <div className="w-full relative flex items-center justify-center" style={{ height: 40 }}>
        {/* Left arm */}
        <div className={`absolute left-0 top-1/2 -translate-y-1/2 h-0.5 ${hasMapping ? "bg-primary" : "bg-gray-200"}`} style={{ width: "calc(50% - 28px)" }} />

        {/* Cardinality badge — click to cycle */}
        <button
          type="button"
          onClick={onCycleCardinality}
          title="Click to change cardinality"
          className={`z-10 flex items-center gap-0.5 px-2.5 py-1.5 border-2 font-mono font-bold text-sm transition-all hover:scale-105 active:scale-95
            ${hasMapping
              ? "bg-white border-primary text-primary shadow-[2px_2px_0px_0px_rgba(99,102,241,0.2)]"
              : "bg-white border-gray-200 text-gray-400"
            }`}
        >
          <span className={parts0 === "N" ? "text-purple-500" : "text-primary"}>{parts0}</span>
          <span className="text-gray-300 mx-0.5">:</span>
          <span className={parts1 === "N" || parts1 === "M" ? "text-purple-500" : "text-primary"}>{parts1}</span>
        </button>

        {/* Right arm with arrow */}
        <div className={`absolute right-0 top-1/2 -translate-y-1/2 h-0.5 ${hasMapping ? "bg-primary" : "bg-gray-200"}`} style={{ width: "calc(50% - 28px)" }}>
          {/* Arrowhead */}
          <div className={`absolute right-0 top-1/2 -translate-y-1/2 w-0 h-0
            border-t-[4px] border-t-transparent
            border-b-[4px] border-b-transparent
            border-l-[7px] ${hasMapping ? "border-l-primary" : "border-l-gray-200"}`} />
        </div>
      </div>

      {/* Hint: click to cycle */}
      <p className="text-[8px] text-gray-400 uppercase tracking-wider -mt-1">↑ click to cycle</p>

      {/* Join type selector */}
      <div className="w-full flex flex-col gap-1">
        <p className="text-[8px] text-gray-400 uppercase tracking-wider text-center mb-0.5">Join Type</p>
        {JOIN_TYPES.map((jt) => (
          <button
            key={jt.value}
            type="button"
            onClick={() => onSetJoinType(jt.value)}
            title={jt.desc}
            className={`w-full flex items-center gap-1.5 px-2 py-1 text-[10px] font-label uppercase tracking-wider transition-all border
              ${joinType === jt.value
                ? "bg-primary/10 border-primary/30 text-primary font-bold"
                : "border-gray-100 text-gray-400 hover:border-gray-200 hover:text-gray-600"
              }`}
          >
            <Icon name={jt.icon} size={12} />
            {jt.label}
            {joinType === jt.value && <span className="ml-auto text-[8px]">✓</span>}
          </button>
        ))}
      </div>

      {/* Key mapping hint */}
      {hasMapping && (
        <div className="w-full text-center text-[8px] text-gray-400 border-t border-gray-100 pt-2">
          <span className="text-gray-500 font-medium">{sourceName || "src"}</span>
          <span className="text-gray-300 mx-1">·</span>
          <span className="text-primary">{primaryKey}</span>
          <br />
          <span className="text-gray-300">joins</span>
          <br />
          <span className="text-gray-500 font-medium">{targetName || "tgt"}</span>
          <span className="text-gray-300 mx-1">·</span>
          <span className="text-secondary">{foreignKey}</span>
        </div>
      )}
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────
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

  // Build entity data from Step 1 tables
  const entities = useMemo(() => {
    return tables.map((t) => ({
      name: t.name,
      columns: (t.columns && t.columns.length > 0 ? t.columns : [`${t.name}_id`, "name", "created_at"]).map((col, i) => ({
        name: col,
        type: colType(col, i),
      })),
    }));
  }, [tables]);

  const entityNames = entities.map((e) => e.name);
  const getColumns = (name: string) => entities.find((e) => e.name === name)?.columns ?? [];

  const resetForm = useCallback(() => {
    setForm(emptyForm);
    setSelectedId(null);
    setIsAdding(false);
  }, []);

  const handleSelectRelation = useCallback((rel: Relation) => {
    setSelectedId(rel.id);
    setIsAdding(false);
    setForm({ sourceEntity: rel.sourceEntity, targetEntity: rel.targetEntity, cardinality: rel.cardinality, primaryKey: rel.primaryKey, foreignKey: rel.foreignKey, joinType: rel.joinType });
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

  const cycleCardinality = useCallback(() => {
    setForm((p) => {
      const idx = CARDINALITY_CYCLE.indexOf(p.cardinality);
      return { ...p, cardinality: CARDINALITY_CYCLE[(idx + 1) % CARDINALITY_CYCLE.length] };
    });
  }, []);

  const canSave = form.sourceEntity && form.targetEntity && form.primaryKey && form.foreignKey;

  if (!model) return <div className="p-8 text-on-surface-variant">Loading...</div>;

  const showEditor = isAdding || selectedId !== null;

  return (
    <div className="flex flex-col h-[calc(100vh-var(--topbar-height))] overflow-hidden -mx-[var(--content-padding)] -mb-[var(--content-padding)]">
      <div className="shrink-0">
        <SemanticWizardStepper currentStep={3} />
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar — relationship list */}
        <aside className="w-64 border-r border-outline-variant/15 bg-surface-container-lowest flex flex-col overflow-y-auto shrink-0">
          <div className="p-4 border-b border-outline-variant/15 sticky top-0 bg-surface-container-lowest z-10">
            <h2 className="font-headline text-base font-bold mb-3 text-on-surface">Relationships</h2>
            <button
              type="button"
              onClick={handleAdd}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-primary/10 text-primary hover:bg-primary/20 transition-colors border border-primary/20 font-label text-xs uppercase tracking-wider"
            >
              <Icon name="add" size={16} /> Add Relationship
            </button>
          </div>

          <div className="flex flex-col p-3 gap-1.5">
            {relations.map((r) => {
              const isActive = selectedId === r.id;
              return (
                <div
                  key={r.id}
                  className={`flex items-start gap-2 p-3 cursor-pointer relative transition-colors border ${
                    isActive ? "border-primary/40 bg-primary/5" : "border-outline-variant/20 hover:bg-surface-container-low"
                  }`}
                >
                  {isActive && <div className="absolute left-0 top-0 bottom-0 w-0.5 bg-primary" />}
                  <button type="button" className="flex-1 text-left min-w-0" onClick={() => handleSelectRelation(r)}>
                    <div className="font-mono text-xs font-semibold text-on-surface truncate">
                      {r.sourceEntity}
                      <span className="text-gray-300 mx-1">→</span>
                      {r.targetEntity}
                    </div>
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className="font-mono text-[9px] bg-primary/10 text-primary px-1 py-0.5 border border-primary/20">{r.cardinality}</span>
                      <span className="font-label text-[9px] uppercase text-gray-400">{r.joinType}</span>
                      {r.primaryKey && r.foreignKey && (
                        <span className="font-mono text-[8px] text-gray-400">{r.primaryKey}·{r.foreignKey}</span>
                      )}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(r.id)}
                    className="text-gray-300 hover:text-red-400 transition-colors p-0.5 shrink-0"
                  >
                    <Icon name="close" size={12} />
                  </button>
                </div>
              );
            })}

            {relations.length === 0 && (
              <div className="py-8 text-center">
                <Icon name="account_tree" size={28} className="text-on-surface-variant/30 mb-2 mx-auto" />
                <p className="font-body text-xs text-on-surface-variant">No relationships yet</p>
              </div>
            )}
          </div>
        </aside>

        {/* Main canvas */}
        <div className="flex-1 overflow-y-auto bg-[#FAFAFC]">
          {showEditor ? (
            <div className="h-full flex flex-col p-[5px] gap-2">
              {/* Header */}
              <div className="flex items-center justify-between shrink-0">
                <div>
                  <h2 className="font-headline text-xl font-bold text-on-surface">
                    {selectedId ? "Edit Relationship" : "New Relationship"}
                  </h2>
                  <p className="font-label text-xs text-gray-400 uppercase tracking-wider mt-0.5">
                    Select entities · click columns to map keys · toggle cardinality & join type on the connector
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={resetForm}
                    className="px-4 py-2 border border-outline-variant text-on-surface font-label text-xs uppercase tracking-wider hover:bg-surface-container-low transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirm}
                    disabled={!canSave}
                    className={`px-6 py-2 font-label text-xs uppercase tracking-wider transition-all
                      ${canSave
                        ? "bg-primary text-on-primary shadow-[3px_3px_0px_0px_rgba(99,102,241,0.25)] hover:shadow-none hover:translate-x-0.5 hover:translate-y-0.5"
                        : "bg-gray-100 text-gray-300 cursor-not-allowed"
                      }`}
                  >
                    {selectedId ? "Update" : "Save Relation"}
                  </button>
                </div>
              </div>

              {/* Interactive diagram canvas */}
              <div className="flex-1 flex items-stretch gap-0 min-h-0 bg-white border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.2)]">
                {/* Source entity */}
                <EntityCard
                  side="source"
                  entityName={form.sourceEntity}
                  selectedCol={form.primaryKey}
                  entities={entityNames.filter((e) => e !== form.targetEntity)}
                  columns={getColumns(form.sourceEntity)}
                  onSelectEntity={(name) => setForm((p) => ({ ...p, sourceEntity: name, primaryKey: "" }))}
                  onSelectCol={(col) => setForm((p) => ({ ...p, primaryKey: col }))}
                />

                {/* Connector */}
                <div className="border-l border-r border-outline-variant/10 bg-[#FAFAFC]">
                  <ConnectorPanel
                    cardinality={form.cardinality}
                    joinType={form.joinType}
                    primaryKey={form.primaryKey}
                    foreignKey={form.foreignKey}
                    sourceName={form.sourceEntity}
                    targetName={form.targetEntity}
                    onCycleCardinality={cycleCardinality}
                    onSetJoinType={(jt) => setForm((p) => ({ ...p, joinType: jt }))}
                  />
                </div>

                {/* Target entity */}
                <EntityCard
                  side="target"
                  entityName={form.targetEntity}
                  selectedCol={form.foreignKey}
                  entities={entityNames.filter((e) => e !== form.sourceEntity)}
                  columns={getColumns(form.targetEntity)}
                  onSelectEntity={(name) => setForm((p) => ({ ...p, targetEntity: name, foreignKey: "" }))}
                  onSelectCol={(col) => setForm((p) => ({ ...p, foreignKey: col }))}
                />
              </div>

              {/* Save status bar */}
              <div className="shrink-0 flex items-center gap-3 px-4 py-2 bg-white border border-outline-variant/15 text-xs font-label">
                <span className={`flex items-center gap-1 ${form.sourceEntity ? "text-green-600" : "text-gray-400"}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${form.sourceEntity ? "bg-green-500" : "bg-gray-200"}`} />
                  Source entity
                </span>
                <span className="text-gray-200">·</span>
                <span className={`flex items-center gap-1 ${form.primaryKey ? "text-green-600" : "text-gray-400"}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${form.primaryKey ? "bg-green-500" : "bg-gray-200"}`} />
                  Primary key
                </span>
                <span className="text-gray-200">·</span>
                <span className={`flex items-center gap-1 ${form.targetEntity ? "text-green-600" : "text-gray-400"}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${form.targetEntity ? "bg-green-500" : "bg-gray-200"}`} />
                  Target entity
                </span>
                <span className="text-gray-200">·</span>
                <span className={`flex items-center gap-1 ${form.foreignKey ? "text-green-600" : "text-gray-400"}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${form.foreignKey ? "bg-green-500" : "bg-gray-200"}`} />
                  Foreign key
                </span>
                {canSave && (
                  <span className="ml-auto text-green-600 font-bold uppercase tracking-wider">Ready to save ✓</span>
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center h-full">
              <div className="text-center">
                <Icon name="account_tree" size={56} className="text-on-surface-variant/20 mb-4 mx-auto" />
                <p className="font-body text-base text-on-surface-variant mb-1">No relationship selected</p>
                <p className="font-body text-xs text-on-surface-variant/60 mb-4">Click a relationship in the sidebar or add a new one</p>
                <button
                  type="button"
                  onClick={handleAdd}
                  className="px-5 py-2 bg-primary text-on-primary font-label text-xs uppercase tracking-wider"
                >
                  + Add Relationship
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
