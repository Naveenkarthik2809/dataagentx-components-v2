import { create } from "zustand";
import {
  type DomainModel,
  type DomainEvent,
  type DomainRule,
  type EventAction,
  type ActionType,
  type SourceTable,
} from "@/lib/mock/generators";
import { mockId } from "@/lib/mock/generators/helpers";
import { apiClient } from "@/lib/api/client";
import {
  normalizeDomainModel,
  type BackendDomainModel,
} from "@/lib/api/domain-model-codec";
import type { BaseStoreState, BaseStoreActions } from "./types";

// ── Tab & Wizard Types ──────────────────────────────────────────────────────

export type DetailTab = "overview" | "entities" | "events" | "rules";
export type EventBuilderStep = 1 | 2;
export type TriggerViewMode = "visual" | "json";
export type DataSelectionMode = "query-builder" | "sql" | "ai";

// ── Store Interface ─────────────────────────────────────────────────────────

interface DomainModelerUIState {
  activeTab: DetailTab;
  eventBuilderStep: EventBuilderStep;
  editingEvent: DomainEvent | null;
  triggerViewMode: TriggerViewMode;
  dataSelectionMode: DataSelectionMode;
  editingRule: DomainRule | null;
  ruleJsonViewOpen: boolean;
  actionSequence: EventAction[];
  completedStages: Record<string, Set<DetailTab>>;
  draftSavedAt: Record<string, string>;
}

interface DomainModelerUIActions {
  setActiveTab: (tab: DetailTab) => void;
  setEventBuilderStep: (step: EventBuilderStep) => void;
  setEditingEvent: (event: DomainEvent | null) => void;
  setTriggerViewMode: (mode: TriggerViewMode) => void;
  setDataSelectionMode: (mode: DataSelectionMode) => void;
  setEditingRule: (rule: DomainRule | null) => void;
  toggleRuleJsonView: () => void;
  addAction: (type: ActionType, label: string) => void;
  removeAction: (id: string) => void;
  reorderAction: (fromIndex: number, toIndex: number) => void;
  setActionSequence: (actions: EventAction[]) => void;

  // Sub-resource save actions
  saveEntities: (modelId: string) => Promise<void>;
  saveEvents: (modelId: string) => Promise<void>;
  saveRules: (modelId: string) => Promise<void>;

  // Model-level mutations
  updateModelField: (id: string, field: string, value: unknown) => void;
  addEventToModel: (modelId: string, event: DomainEvent) => void;
  updateEventInModel: (modelId: string, eventId: string, updates: Partial<DomainEvent>) => void;
  removeEventFromModel: (modelId: string, eventId: string) => void;
  addRuleToModel: (modelId: string, rule: DomainRule) => void;
  updateRuleInModel: (modelId: string, ruleId: string, updates: Partial<DomainRule>) => void;
  removeRuleFromModel: (modelId: string, ruleId: string) => void;
  addSourceTableToModel: (modelId: string, entityIndex: number, table: import("@/lib/mock/generators").SourceTable) => void;
  removeSourceTableFromModel: (modelId: string, tableId: string) => void;
  markStageComplete: (modelId: string, tab: DetailTab) => void;
  saveDraft: (modelId: string) => void;
  isStageAccessible: (modelId: string, tab: DetailTab) => boolean;
}

type DomainModelerStore =
  BaseStoreState<DomainModel> &
  BaseStoreActions<DomainModel> &
  DomainModelerUIState &
  DomainModelerUIActions;

// ── Initial State ───────────────────────────────────────────────────────────

const initialState: BaseStoreState<DomainModel> & DomainModelerUIState = {
  data: [],
  loading: false,
  error: null,
  selectedItem: null,
  meta: null,
  activeTab: "overview",
  eventBuilderStep: 1,
  editingEvent: null,
  triggerViewMode: "visual",
  dataSelectionMode: "query-builder",
  editingRule: null,
  ruleJsonViewOpen: false,
  actionSequence: [],
  completedStages: {},
  draftSavedAt: {},
};

// ── Store ───────────────────────────────────────────────────────────────────

export const useDomainModelerStore = create<DomainModelerStore>((set, get) => ({
  ...initialState,

  // ── Base CRUD Actions (real API calls) ───────────────────────────────────

  fetch: async (params?) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.get<BackendDomainModel[]>("/domain-models", params);
      const raw = Array.isArray(res.data) ? res.data : [];
      set({ data: raw.map(normalizeDomainModel), meta: res.meta ?? null, loading: false });
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  create: async (item) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.post<BackendDomainModel>("/domain-models", item);
      if (res.success && res.data) {
        const normalized = normalizeDomainModel(res.data);
        set((s) => ({ data: [...s.data, normalized], loading: false }));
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
      const res = await apiClient.put<BackendDomainModel>(`/domain-models/${id}`, item);
      if (res.success && res.data) {
        const normalized = normalizeDomainModel(res.data);
        set((s) => {
          const updatedData = s.data.map((d) => (d.id === id ? normalized : d));
          const updatedSelected =
            s.selectedItem?.id === id ? normalized : s.selectedItem;
          return { data: updatedData, selectedItem: updatedSelected, loading: false } as Partial<DomainModelerStore>;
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
      const res = await apiClient.delete(`/domain-models/${id}`);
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

  setSelected: (item) => {
    if (item === null) {
      set({ selectedItem: null, activeTab: "overview" });
    } else {
      set({ selectedItem: item, activeTab: "overview" });
    }
  },

  reset: () => set({ ...initialState }),

  // ── Sub-resource Save Actions ───────────────────────────────────────────

  saveEntities: async (modelId: string) => {
    set({ loading: true, error: null });
    try {
      const model = get().data.find((d) => d.id === modelId);
      const entities = model?.entities ?? [];
      const res = await apiClient.put<BackendDomainModel>(`/domain-models/${modelId}/entities`, entities);
      if (res.success && res.data) {
        const normalized = normalizeDomainModel(res.data);
        set((s) => ({
          data: s.data.map((d) => (d.id === modelId ? normalized : d)),
          selectedItem: s.selectedItem?.id === modelId ? normalized : s.selectedItem,
        }));
      } else {
        set({ error: res.message });
      }
    } catch (e) {
      set({ error: (e as Error).message });
    } finally {
      set({ loading: false });
    }
  },

  saveEvents: async (modelId: string) => {
    set({ loading: true, error: null });
    try {
      const model = get().data.find((d) => d.id === modelId);
      const events = model?.events ?? [];
      const res = await apiClient.put<BackendDomainModel>(`/domain-models/${modelId}/events`, events);
      if (res.success && res.data) {
        const normalized = normalizeDomainModel(res.data);
        set((s) => ({
          data: s.data.map((d) => (d.id === modelId ? normalized : d)),
          selectedItem: s.selectedItem?.id === modelId ? normalized : s.selectedItem,
        }));
      } else {
        set({ error: res.message });
      }
    } catch (e) {
      set({ error: (e as Error).message });
    } finally {
      set({ loading: false });
    }
  },

  saveRules: async (modelId: string) => {
    set({ loading: true, error: null });
    try {
      const model = get().data.find((d) => d.id === modelId);
      const rules = model?.rules ?? [];
      const res = await apiClient.put<BackendDomainModel>(`/domain-models/${modelId}/rules`, rules);
      if (res.success && res.data) {
        const normalized = normalizeDomainModel(res.data);
        set((s) => ({
          data: s.data.map((d) => (d.id === modelId ? normalized : d)),
          selectedItem: s.selectedItem?.id === modelId ? normalized : s.selectedItem,
        }));
      } else {
        set({ error: res.message });
      }
    } catch (e) {
      set({ error: (e as Error).message });
    } finally {
      set({ loading: false });
    }
  },

  // ── UI Actions ──────────────────────────────────────────────────────────

  setActiveTab: (tab) => set({ activeTab: tab }),

  setEventBuilderStep: (step) => set({ eventBuilderStep: step }),

  setEditingEvent: (event) => set({ editingEvent: event }),

  setTriggerViewMode: (mode) => set({ triggerViewMode: mode }),

  setDataSelectionMode: (mode) => set({ dataSelectionMode: mode }),

  setEditingRule: (rule) => set({ editingRule: rule }),

  toggleRuleJsonView: () => set((s) => ({ ruleJsonViewOpen: !s.ruleJsonViewOpen })),

  // ── Action Sequence Management ──────────────────────────────────────────

  addAction: (type, label) => {
    set((s) => {
      const maxOrder = s.actionSequence.reduce((max, a) => Math.max(max, a.order), 0);
      const newAction: EventAction = {
        id: mockId("act"),
        type,
        label,
        config: {},
        order: maxOrder + 1,
      };
      return { actionSequence: [...s.actionSequence, newAction] };
    });
  },

  removeAction: (id) => {
    set((s) => {
      const filtered = s.actionSequence.filter((a) => a.id !== id);
      return {
        actionSequence: filtered.map((a, i) => ({ ...a, order: i + 1 })),
      };
    });
  },

  reorderAction: (fromIndex, toIndex) => {
    set((s) => {
      const seq = [...s.actionSequence];
      const [moved] = seq.splice(fromIndex, 1);
      seq.splice(toIndex, 0, moved);
      return {
        actionSequence: seq.map((a, i) => ({ ...a, order: i + 1 })),
      };
    });
  },

  setActionSequence: (actions) => set({ actionSequence: actions }),

  // ── Model-Level Mutations ───────────────────────────────────────────────

  updateModelField: (id, field, value) => {
    set((s) => {
      const data = s.data.map((d) =>
        d.id === id ? { ...d, [field]: value, updatedAt: new Date().toISOString() } : d,
      );
      const selectedItem = s.selectedItem?.id === id
        ? { ...s.selectedItem, [field]: value, updatedAt: new Date().toISOString() }
        : s.selectedItem;
      return { data, selectedItem } as Partial<DomainModelerStore>;
    });
  },

  addEventToModel: (modelId, event) => {
    set((s) => {
      const data = s.data.map((d) =>
        d.id === modelId ? { ...d, events: [...d.events, event] } : d,
      );
      const selectedItem = s.selectedItem?.id === modelId
        ? { ...s.selectedItem, events: [...s.selectedItem.events, event] }
        : s.selectedItem;
      return { data, selectedItem } as Partial<DomainModelerStore>;
    });
  },

  updateEventInModel: (modelId, eventId, updates) => {
    set((s) => {
      const updateEvents = (events: DomainEvent[]) =>
        events.map((e) => (e.id === eventId ? { ...e, ...updates } : e));
      const data = s.data.map((d) =>
        d.id === modelId ? { ...d, events: updateEvents(d.events) } : d,
      );
      const selectedItem = s.selectedItem?.id === modelId
        ? { ...s.selectedItem, events: updateEvents(s.selectedItem.events) }
        : s.selectedItem;
      return { data, selectedItem } as Partial<DomainModelerStore>;
    });
  },

  removeEventFromModel: (modelId, eventId) => {
    set((s) => {
      const filterEvents = (events: DomainEvent[]) => events.filter((e) => e.id !== eventId);
      const data = s.data.map((d) =>
        d.id === modelId ? { ...d, events: filterEvents(d.events) } : d,
      );
      const selectedItem = s.selectedItem?.id === modelId
        ? { ...s.selectedItem, events: filterEvents(s.selectedItem.events) }
        : s.selectedItem;
      return { data, selectedItem, editingEvent: s.editingEvent?.id === eventId ? null : s.editingEvent } as Partial<DomainModelerStore>;
    });
  },

  addRuleToModel: (modelId, rule) => {
    set((s) => {
      const data = s.data.map((d) =>
        d.id === modelId ? { ...d, rules: [...d.rules, rule] } : d,
      );
      const selectedItem = s.selectedItem?.id === modelId
        ? { ...s.selectedItem, rules: [...s.selectedItem.rules, rule] }
        : s.selectedItem;
      return { data, selectedItem } as Partial<DomainModelerStore>;
    });
  },

  updateRuleInModel: (modelId, ruleId, updates) => {
    set((s) => {
      const updateRules = (rules: DomainRule[]) =>
        rules.map((r) => (r.id === ruleId ? { ...r, ...updates } : r));
      const data = s.data.map((d) =>
        d.id === modelId ? { ...d, rules: updateRules(d.rules) } : d,
      );
      const selectedItem = s.selectedItem?.id === modelId
        ? { ...s.selectedItem, rules: updateRules(s.selectedItem.rules) }
        : s.selectedItem;
      return { data, selectedItem } as Partial<DomainModelerStore>;
    });
  },

  removeRuleFromModel: (modelId, ruleId) => {
    set((s) => {
      const filterRules = (rules: DomainRule[]) => rules.filter((r) => r.id !== ruleId);
      const data = s.data.map((d) =>
        d.id === modelId ? { ...d, rules: filterRules(d.rules) } : d,
      );
      const selectedItem = s.selectedItem?.id === modelId
        ? { ...s.selectedItem, rules: filterRules(s.selectedItem.rules) }
        : s.selectedItem;
      return { data, selectedItem, editingRule: s.editingRule?.id === ruleId ? null : s.editingRule } as Partial<DomainModelerStore>;
    });
  },

  addSourceTableToModel: (modelId, entityIndex, table) => {
    set((s) => {
      const addTable = (model: DomainModel) => ({
        ...model,
        entities: model.entities.map((e, i) =>
          i === entityIndex ? { ...e, sourceTables: [...e.sourceTables, table] } : e,
        ),
      });
      const data = s.data.map((d) => (d.id === modelId ? addTable(d) : d));
      const selectedItem = s.selectedItem?.id === modelId ? addTable(s.selectedItem) : s.selectedItem;
      return { data, selectedItem } as Partial<DomainModelerStore>;
    });
  },

  removeSourceTableFromModel: (modelId, tableId) => {
    set((s) => {
      const removeTable = (model: DomainModel) => ({
        ...model,
        entities: model.entities.map((e) => ({
          ...e,
          sourceTables: e.sourceTables.filter((t) => t.id !== tableId),
        })),
      });
      const data = s.data.map((d) => (d.id === modelId ? removeTable(d) : d));
      const selectedItem = s.selectedItem?.id === modelId ? removeTable(s.selectedItem) : s.selectedItem;
      return { data, selectedItem } as Partial<DomainModelerStore>;
    });
  },

  markStageComplete: (modelId, tab) => {
    set((s) => {
      const existing = s.completedStages[modelId] ?? new Set<DetailTab>();
      const updated = new Set(existing);
      updated.add(tab);
      return { completedStages: { ...s.completedStages, [modelId]: updated } };
    });
  },

  saveDraft: (modelId) => {
    set((s) => ({
      draftSavedAt: { ...s.draftSavedAt, [modelId]: new Date().toISOString() },
    }));
  },

  isStageAccessible: (modelId, tab) => {
    const s = get();
    const tabOrder: DetailTab[] = ["overview", "entities", "events", "rules"];
    const idx = tabOrder.indexOf(tab);
    if (idx <= 0) return true; // overview always accessible
    // Check if previous stage is completed, or allow skip
    const prevTab = tabOrder[idx - 1];
    const completed = s.completedStages[modelId];
    return completed?.has(prevTab) ?? false;
  },
}));
