/**
 * Semantic Model Store — Single Zustand store for CRUD on semantic models.
 * Manages listing, selection, creation, editing, deletion, tables, mapping,
 * relations, rules, metrics, and security — all per-model.
 */

import { create } from "zustand";
import { apiClient } from "@/lib/api/client";
import type { DataModel } from "@/lib/semantic-architect/types";

// Re-export all types from the dedicated types file
export type {
  SemanticTable,
  GovernanceTag,
  MappedEntity,
  Cardinality,
  JoinType,
  Relation,
  RuleStatus,
  ValidationRule,
  AggregationType,
  MetricDataType,
  Metric,
  RlsRule,
  ColumnMasking,
  SemanticModelState,
  SemanticModelActions,
  SemanticModelStore,
} from "@/stores/semantic-model-store.types";

import type {
  SemanticTable,
  MappedEntity,
  Relation,
  ValidationRule,
  Metric,
  RlsRule,
  ColumnMasking,
  SemanticModelState,
  SemanticModelStore,
} from "@/stores/semantic-model-store.types";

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
  data: [],
  selectedItem: null,
  loading: false,
  error: null,
  meta: null,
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

  fetch: async (params?) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.get<DataModel[]>("/semantic-models", params);
      set({ data: Array.isArray(res.data) ? res.data : [], meta: res.meta ?? null, loading: false });
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  create: async (item) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.post<DataModel>("/semantic-models", item);
      if (res.success) {
        set((s) => ({ data: [...s.data, res.data], loading: false }));
      } else {
        set({ error: res.message, loading: false });
      }
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  update: async (id, item) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.put<DataModel>(`/semantic-models/${id}`, item);
      if (res.success) {
        set((s) => {
          const updatedData = s.data.map((d) => d.id === id ? { ...d, ...res.data } : d);
          const updatedSelected = s.selectedItem?.id === id
            ? { ...s.selectedItem, ...res.data } : s.selectedItem;
          return { data: updatedData, selectedItem: updatedSelected, loading: false } as Partial<SemanticModelStore>;
        });
      } else {
        set({ error: res.message, loading: false });
      }
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  remove: async (id) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.delete(`/semantic-models/${id}`);
      if (res.success) {
        set((s) => ({
          data: s.data.filter((d) => d.id !== id),
          selectedItem: s.selectedItem?.id === id ? null : s.selectedItem,
          loading: false,
        }));
      } else {
        set({ error: res.message, loading: false });
      }
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  setSelected: (item) => set({ selectedItem: item }),
  reset: () => set({ ...initialState }),

  // ── Sub-resource save actions ───────────────────────────────────────────

  saveTables: async (modelId) => {
    set({ loading: true, error: null });
    try {
      const tables = get().modelTables[modelId] ?? [];
      const res = await apiClient.put(`/semantic-models/${modelId}/tables`, tables);
      if (!res.success) set({ error: res.message });
    } catch (e) {
      set({ error: (e as Error).message });
    } finally {
      set({ loading: false });
    }
  },

  saveMappings: async (modelId) => {
    set({ loading: true, error: null });
    try {
      const mappings = get().modelMappings[modelId] ?? [];
      const res = await apiClient.put(`/semantic-models/${modelId}/mappings`, mappings);
      if (!res.success) set({ error: res.message });
    } catch (e) {
      set({ error: (e as Error).message });
    } finally {
      set({ loading: false });
    }
  },

  saveRelations: async (modelId) => {
    set({ loading: true, error: null });
    try {
      const relations = get().modelRelations[modelId] ?? [];
      const res = await apiClient.put(`/semantic-models/${modelId}/relations`, relations);
      if (!res.success) set({ error: res.message });
    } catch (e) {
      set({ error: (e as Error).message });
    } finally {
      set({ loading: false });
    }
  },

  saveMetrics: async (modelId) => {
    set({ loading: true, error: null });
    try {
      const metrics = get().modelMetrics[modelId] ?? [];
      const res = await apiClient.put(`/semantic-models/${modelId}/metrics`, metrics);
      if (!res.success) set({ error: res.message });
    } catch (e) {
      set({ error: (e as Error).message });
    } finally {
      set({ loading: false });
    }
  },

  saveRules: async (modelId) => {
    set({ loading: true, error: null });
    try {
      const rules = get().modelRules[modelId] ?? [];
      const res = await apiClient.put(`/semantic-models/${modelId}/rules`, rules);
      if (!res.success) set({ error: res.message });
    } catch (e) {
      set({ error: (e as Error).message });
    } finally {
      set({ loading: false });
    }
  },

  saveSecurity: async (modelId) => {
    set({ loading: true, error: null });
    try {
      const rls = get().modelRls[modelId] ?? [];
      const masking = get().modelMasking[modelId] ?? [];
      const res = await apiClient.put(`/semantic-models/${modelId}/security`, { rls, masking });
      if (!res.success) set({ error: res.message });
    } catch (e) {
      set({ error: (e as Error).message });
    } finally {
      set({ loading: false });
    }
  },

  // Tables
  addTablesToModel: (modelId, tables) => set((s) => {
    const existing = s.modelTables[modelId] ?? [];
    const ids = new Set(existing.map((t) => t.id));
    return { modelTables: { ...s.modelTables, [modelId]: [...existing, ...tables.filter((t) => !ids.has(t.id))] } };
  }),
  setModelTables: (modelId, tables) => set((s) => ({
    modelTables: { ...s.modelTables, [modelId]: tables },
  })),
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
