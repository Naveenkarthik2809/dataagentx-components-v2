/**
 * Semantic Model Store — Single Zustand store for CRUD on semantic models.
 * Manages listing, selection, creation, editing, deletion, tables, mapping,
 * relations, rules, metrics, and security — all per-model.
 */

import { create } from "zustand";
import type { DataModel } from "@/lib/semantic-architect/types";
import {
  featuredModel,
  models as seedModels,
} from "@/lib/semantic-architect/mock-data";

// ── Per-model data types ────────────────────────────────────────────────────

export interface SemanticTable {
  id: string;
  name: string;
  schema: string;
  connectionName: string;
  columnCount: number;
  rows: string;
}

export type GovernanceTag = "PII" | "PHI" | "Sensitive" | "General";

export interface MappedEntity {
  id: string;
  businessName: string;
  dataType: string;
  sqlExpression: string;
  sourceColumn: string;
  entityType: "dimension" | "measure";
  governanceTags: GovernanceTag[];
  retentionPolicy: string;
  accessLevel: string;
}

export type Cardinality = "1:1" | "1:N" | "N:1" | "N:M";
export type JoinType = "inner" | "left" | "right";

export interface Relation {
  id: string;
  sourceEntity: string;
  targetEntity: string;
  cardinality: Cardinality;
  primaryKey: string;
  foreignKey: string;
  joinType: JoinType;
}

export type RuleStatus = "active" | "failing" | "disabled";

export interface ValidationRule {
  id: string;
  name: string;
  description: string;
  status: RuleStatus;
  targetEntity: string;
  condition: string;
  action: string;
  sqlExpression: string;
}

export type AggregationType = "SUM" | "COUNT" | "AVG" | "MIN" | "MAX";
export type MetricDataType = "currency" | "integer" | "decimal" | "percentage";

export interface Metric {
  id: string;
  name: string;
  entity: string;
  aggregation: AggregationType;
  dataType: MetricDataType;
  expression: string;
}

export interface RlsRule {
  id: string;
  name: string;
  entity: string;
  condition: string;
  roles: string;
}

export interface ColumnMasking {
  id: string;
  column: string;
  entity: string;
  dataType: string;
  pattern: string;
  exemptRoles: string;
}

// ── Store Interface ─────────────────────────────────────────────────────────

interface SemanticModelState {
  data: DataModel[];
  selectedItem: DataModel | null;
  loading: boolean;
  error: string | null;
  // Per-model data keyed by model id
  modelTables: Record<string, SemanticTable[]>;
  modelMappings: Record<string, MappedEntity[]>;
  modelRelations: Record<string, Relation[]>;
  modelRules: Record<string, ValidationRule[]>;
  modelMetrics: Record<string, Metric[]>;
  modelRls: Record<string, RlsRule[]>;
  modelMasking: Record<string, ColumnMasking[]>;
  // Wizard state
  wizardConnectionId: string | null;
  wizardTableIds: Set<string>;
  wizardModelName: string;
  wizardActive: boolean;
  wizardMode: "new" | "edit";
  wizardModelId: string | null;
  wizardStep: number;
}

interface SemanticModelActions {
  create: (item: Partial<DataModel>) => void;
  update: (id: string, item: Partial<DataModel>) => void;
  remove: (id: string) => void;
  setSelected: (item: DataModel | null) => void;
  reset: () => void;
  // Tables
  addTablesToModel: (modelId: string, tables: SemanticTable[]) => void;
  removeTableFromModel: (modelId: string, tableId: string) => void;
  // Mappings
  addMapping: (modelId: string, mapping: MappedEntity) => void;
  updateMapping: (modelId: string, mappingId: string, updates: Partial<MappedEntity>) => void;
  removeMapping: (modelId: string, mappingId: string) => void;
  // Relations
  addRelation: (modelId: string, relation: Relation) => void;
  updateRelation: (modelId: string, relationId: string, updates: Partial<Relation>) => void;
  removeRelation: (modelId: string, relationId: string) => void;
  // Rules
  addRule: (modelId: string, rule: ValidationRule) => void;
  updateRule: (modelId: string, ruleId: string, updates: Partial<ValidationRule>) => void;
  removeRule: (modelId: string, ruleId: string) => void;
  // Metrics
  addMetric: (modelId: string, metric: Metric) => void;
  updateMetric: (modelId: string, metricId: string, updates: Partial<Metric>) => void;
  removeMetric: (modelId: string, metricId: string) => void;
  // Security - RLS
  addRls: (modelId: string, rule: RlsRule) => void;
  updateRls: (modelId: string, ruleId: string, updates: Partial<RlsRule>) => void;
  removeRls: (modelId: string, ruleId: string) => void;
  // Security - Masking
  addMasking: (modelId: string, masking: ColumnMasking) => void;
  updateMasking: (modelId: string, maskingId: string, updates: Partial<ColumnMasking>) => void;
  removeMasking: (modelId: string, maskingId: string) => void;
  // Wizard
  startWizard: () => void;
  loadWizardForEdit: (model: DataModel) => void;
  resetWizard: () => void;
  setWizardModelName: (name: string) => void;
  setWizardConnection: (id: string | null) => void;
  toggleWizardTable: (id: string) => void;
  setWizardStep: (step: number) => void;
  saveWizard: () => void;
  deployWizard: () => void;
}

type SemanticModelStore = SemanticModelState & SemanticModelActions;

const allSeedModels: DataModel[] = [featuredModel, ...seedModels];

const wizardDefaults = {
  wizardConnectionId: null as string | null,
  wizardTableIds: new Set<string>(),
  wizardModelName: "New Semantic Model",
  wizardActive: false,
  wizardMode: "new" as const,
  wizardModelId: null as string | null,
  wizardStep: 1,
};

const initialState: SemanticModelState = {
  data: [...allSeedModels],
  selectedItem: null,
  loading: false,
  error: null,
  modelTables: {},
  modelMappings: {},
  modelRelations: {},
  modelRules: {},
  modelMetrics: {},
  modelRls: {},
  modelMasking: {},
  ...wizardDefaults,
};

// ── Generic per-model array helpers ─────────────────────────────────────────

function addToRecord<T extends { id: string }>(
  record: Record<string, T[]>, modelId: string, item: T,
): Record<string, T[]> {
  return { ...record, [modelId]: [...(record[modelId] ?? []), item] };
}

function updateInRecord<T extends { id: string }>(
  record: Record<string, T[]>, modelId: string, itemId: string, updates: Partial<T>,
): Record<string, T[]> {
  return {
    ...record,
    [modelId]: (record[modelId] ?? []).map((i) => (i.id === itemId ? { ...i, ...updates } : i)),
  };
}

function removeFromRecord<T extends { id: string }>(
  record: Record<string, T[]>, modelId: string, itemId: string,
): Record<string, T[]> {
  return { ...record, [modelId]: (record[modelId] ?? []).filter((i) => i.id !== itemId) };
}

// ── Store ───────────────────────────────────────────────────────────────────

export const useSemanticModelStore = create<SemanticModelStore>((set, get) => ({
  ...initialState,

  create: (item) => {
    const newModel: DataModel = {
      id: `sm-${Date.now()}`, name: "New Semantic Model", version: "V1.0.0",
      status: "draft", team: "Current Team", lastActivity: "Just now",
      entityCount: 0, description: "", action: "EDIT", ...item,
    };
    set((s) => ({ data: [...s.data, newModel] }));
  },

  update: (id, item) => {
    set((s) => {
      const updatedData = s.data.map((d) => d.id === id ? { ...d, ...item, lastActivity: "Just now" } : d);
      const updatedSelected = s.selectedItem?.id === id
        ? { ...s.selectedItem, ...item, lastActivity: "Just now" } : s.selectedItem;
      return { data: updatedData, selectedItem: updatedSelected } as Partial<SemanticModelStore>;
    });
  },

  remove: (id) => set((s) => ({
    data: s.data.filter((d) => d.id !== id),
    selectedItem: s.selectedItem?.id === id ? null : s.selectedItem,
  })),

  setSelected: (item) => set({ selectedItem: item }),
  reset: () => set({ ...initialState, data: [...allSeedModels] }),

  // Tables
  addTablesToModel: (modelId, tables) => set((s) => {
    const existing = s.modelTables[modelId] ?? [];
    const ids = new Set(existing.map((t) => t.id));
    return { modelTables: { ...s.modelTables, [modelId]: [...existing, ...tables.filter((t) => !ids.has(t.id))] } };
  }),
  removeTableFromModel: (mid, tid) => set((s) => ({
    modelTables: { ...s.modelTables, [mid]: (s.modelTables[mid] ?? []).filter((t) => t.id !== tid) },
  })),

  // Mappings
  addMapping: (mid, m) => set((s) => ({ modelMappings: addToRecord(s.modelMappings, mid, m) })),
  updateMapping: (mid, id, u) => set((s) => ({ modelMappings: updateInRecord(s.modelMappings, mid, id, u) })),
  removeMapping: (mid, id) => set((s) => ({ modelMappings: removeFromRecord(s.modelMappings, mid, id) })),

  // Relations
  addRelation: (mid, r) => set((s) => ({ modelRelations: addToRecord(s.modelRelations, mid, r) })),
  updateRelation: (mid, id, u) => set((s) => ({ modelRelations: updateInRecord(s.modelRelations, mid, id, u) })),
  removeRelation: (mid, id) => set((s) => ({ modelRelations: removeFromRecord(s.modelRelations, mid, id) })),

  // Rules
  addRule: (mid, r) => set((s) => ({ modelRules: addToRecord(s.modelRules, mid, r) })),
  updateRule: (mid, id, u) => set((s) => ({ modelRules: updateInRecord(s.modelRules, mid, id, u) })),
  removeRule: (mid, id) => set((s) => ({ modelRules: removeFromRecord(s.modelRules, mid, id) })),

  // Metrics
  addMetric: (mid, m) => set((s) => ({ modelMetrics: addToRecord(s.modelMetrics, mid, m) })),
  updateMetric: (mid, id, u) => set((s) => ({ modelMetrics: updateInRecord(s.modelMetrics, mid, id, u) })),
  removeMetric: (mid, id) => set((s) => ({ modelMetrics: removeFromRecord(s.modelMetrics, mid, id) })),

  // RLS
  addRls: (mid, r) => set((s) => ({ modelRls: addToRecord(s.modelRls, mid, r) })),
  updateRls: (mid, id, u) => set((s) => ({ modelRls: updateInRecord(s.modelRls, mid, id, u) })),
  removeRls: (mid, id) => set((s) => ({ modelRls: removeFromRecord(s.modelRls, mid, id) })),

  // Masking
  addMasking: (mid, m) => set((s) => ({ modelMasking: addToRecord(s.modelMasking, mid, m) })),
  updateMasking: (mid, id, u) => set((s) => ({ modelMasking: updateInRecord(s.modelMasking, mid, id, u) })),
  removeMasking: (mid, id) => set((s) => ({ modelMasking: removeFromRecord(s.modelMasking, mid, id) })),

  // Wizard
  startWizard: () => set({ ...wizardDefaults, wizardActive: true, wizardMode: "new", wizardModelId: `sm-${Date.now()}`, wizardTableIds: new Set(), wizardStep: 1 }),
  loadWizardForEdit: (model) => {
    const tables = get().modelTables[model.id] ?? [];
    set({ ...wizardDefaults, wizardActive: true, wizardMode: "edit", wizardModelId: model.id, wizardModelName: model.name, wizardTableIds: new Set(tables.map((t) => t.id)), wizardConnectionId: null, wizardStep: 1 });
  },
  resetWizard: () => set({ ...wizardDefaults, wizardTableIds: new Set(), wizardStep: 1 }),
  setWizardModelName: (name) => set({ wizardModelName: name }),
  setWizardConnection: (id) => set({ wizardConnectionId: id, wizardTableIds: new Set() }),
  toggleWizardTable: (id) => { const next = new Set(get().wizardTableIds); if (next.has(id)) next.delete(id); else next.add(id); set({ wizardTableIds: next }); },
  setWizardStep: (step) => set({ wizardStep: step }),
  saveWizard: () => {
    const s = get();
    const modelId = s.wizardModelId ?? `sm-${Date.now()}`;
    if (s.wizardMode === "new" && !s.data.find((d) => d.id === modelId)) {
      get().create({ id: modelId, name: s.wizardModelName, description: `Semantic model with ${s.wizardTableIds.size} tables`, entityCount: s.wizardTableIds.size });
    } else {
      get().update(modelId, { name: s.wizardModelName });
    }
  },
  deployWizard: () => {
    get().saveWizard();
    const modelId = get().wizardModelId;
    if (modelId) get().update(modelId, { status: "active" });
    set({ ...wizardDefaults, wizardTableIds: new Set(), wizardStep: 1 });
  },
}));
