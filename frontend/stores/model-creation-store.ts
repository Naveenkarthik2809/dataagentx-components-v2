/**
 * Model Creation Store — manages the domain model creation wizard state.
 *
 * Backend communication lifecycle:
 *  1. startCreation()     — initialises local state; pre-fetches semantic models
 *                           from the backend so Step 1 can show them immediately.
 *  2. goToStep2()         — validates Step 1 then calls createInBackend() which
 *                           POSTs a stub record and stores the real UUID as backendId.
 *  3. Step 2 mutations    — every change to events/actions schedules a debounced
 *                           PUT /domain-models/{backendId}/events auto-save.
 *  4. deploy()            — cancels the debounce, flushes entities + events to the
 *                           backend in sequence, then pushes the normalised API
 *                           response into the domain-modeler listing store.
 */

import { create } from "zustand";
import { mockId } from "@/lib/mock/generators/helpers";
import { useDomainModelerStore } from "./domain-modeler-store";
import { useSemanticModelStore } from "./semantic-model-store";
import { apiClient } from "@/lib/api/client";
import {
  normalizeDomainModel,
  buildEntitiesPayload,
  buildEventsPayload,
  type BackendDomainModel,
} from "@/lib/api/domain-model-codec";
import type {
  DomainModel,
  DomainEvent,
  EventAction,
  ActionType,
  EventClassification,
  ConditionOperator,
  DatabaseType,
  SourceTable,
  Entity,
  IndustryCategory,
} from "@/lib/mock/generators";

// ── Types ────────────────────────────────────────────────────────────────────

export interface TriggerRow {
  id: string;
  entity: string;
  field: string;
  operator: string;
  value: string;
}

export interface CreationEvent {
  id: string;
  name: string;
  classification: string;
  description: string;
  triggers: TriggerRow[];
}

export interface RuleCondition {
  id: string;
  entity: string;
  field: string;
  operator: string;
  value: string;
}

export interface ActionStep {
  id: string;
  type: string;
  icon: string;
  label: string;
  // apply_rule
  ruleName?: string;
  ruleConditions?: RuleCondition[];
  // update_query
  query?: string;
  // trigger_event
  eventName?: string;
  // execute_python
  pythonCode?: string;
  // call_webhook
  webhookUrl?: string;
  webhookMethod?: string;
  webhookAuthType?: "none" | "bearer" | "basic" | "api_key";
  webhookAuthValue?: string;
  webhookHeaders?: { key: string; value: string }[];
  webhookBody?: string;
  webhookTimeout?: number;
  webhookRetries?: number;
}

export type CreationStep = 1 | 2;
export type SubStep = "events" | "actions";
export type CreationMode = "new" | "edit";

interface ModelCreationState {
  active: boolean;
  mode: CreationMode;
  currentStep: CreationStep;
  activeSubStep: SubStep;
  completedSteps: Set<number>;
  /** Temporary client-side ID used before the backend record is created. */
  modelId: string | null;
  /** Real UUID returned by POST /domain-models once the record is persisted. */
  backendId: string | null;
  modelName: string;
  industry: string;
  selectedConnectionId: string | null;
  selectedTableIds: Set<string>;
  /** Table names persisted from Step 1 so Step 2 can reference entities */
  selectedTableNames: string[];
  events: CreationEvent[];
  selectedEventId: string | null;
  actions: ActionStep[];
  draftSavedAt: string | null;
  deployed: boolean;
  /** Version set at deploy time */
  deployVersion: string;
  /** True while a backend save is in flight */
  saving: boolean;
  saveError: string | null;
}

interface ModelCreationActions {
  startCreation: () => void;
  loadForEdit: (model: DomainModel) => void;
  reset: () => void;
  setStep: (step: CreationStep) => void;
  setModelName: (name: string) => void;
  setIndustry: (industry: string) => void;
  setSelectedConnection: (id: string | null) => void;
  setSelectedTableIds: (ids: Iterable<string>) => void;
  toggleTable: (id: string) => void;
  /** Persist table names from Step 1 for use in Step 2 entity dropdowns */
  setSelectedTableNames: (names: string[]) => void;
  setDeployVersion: (version: string) => void;
  addEvent: () => string;
  updateEvent: (id: string, updates: Partial<CreationEvent>) => void;
  removeEvent: (id: string) => void;
  selectEvent: (id: string | null) => void;
  addTriggerToEvent: (eventId: string) => void;
  updateTrigger: (eventId: string, triggerId: string, field: string, value: string) => void;
  removeTrigger: (eventId: string, triggerId: string) => void;
  addAction: (type: string, icon: string, label: string) => void;
  updateAction: (id: string, updates: Partial<ActionStep>) => void;
  removeAction: (id: string) => void;
  addRuleCondition: (actionId: string) => void;
  updateRuleCondition: (actionId: string, condId: string, field: string, value: string) => void;
  removeRuleCondition: (actionId: string, condId: string) => void;
  addWebhookHeader: (actionId: string) => void;
  updateWebhookHeader: (actionId: string, index: number, key: string, value: string) => void;
  removeWebhookHeader: (actionId: string, index: number) => void;
  setActiveSubStep: (sub: SubStep) => void;
  markStepComplete: (step: number) => void;
  validateStep: (step: CreationStep) => { valid: boolean; message: string };
  /**
   * Validate Step 1, then POST a stub domain model to the backend (if not yet
   * created) and advance to Step 2.  Returns a validation/error result.
   */
  goToStep2: () => Promise<{ valid: boolean; message: string }>;
  /** POST /domain-models — creates the stub record and sets backendId. */
  createInBackend: () => Promise<boolean>;
  saveDraft: () => Promise<void>;
  deploy: () => Promise<{ valid: boolean; message: string }>;
  _pushToListing: (model: DomainModel) => void;
  _scheduleEventsSave: () => void;
  _flushEventsSave: () => Promise<void>;
}

// ── Module-level debounce timer ───────────────────────────────────────────────

let _eventsDebounceTimer: ReturnType<typeof setTimeout> | null = null;
/** Module-level promise to prevent concurrent createInBackend calls. */
let _createInBackendPromise: Promise<boolean> | null = null;

const EVENTS_DEBOUNCE_MS = 800;

// ── Initial state ─────────────────────────────────────────────────────────────

const initialState: ModelCreationState = {
  active: false,
  mode: "new",
  currentStep: 1,
  activeSubStep: "events",
  completedSteps: new Set(),
  modelId: null,
  backendId: null,
  modelName: "New Domain Model",
  industry: "healthcare",
  selectedConnectionId: null,
  selectedTableIds: new Set(),
  selectedTableNames: [],
  events: [],
  selectedEventId: null,
  actions: [],
  draftSavedAt: null,
  deployed: false,
  deployVersion: "1.0.0",
  saving: false,
  saveError: null,
};

const autoDraft = () => ({ draftSavedAt: new Date().toISOString() });

// ── Store ─────────────────────────────────────────────────────────────────────

export const useModelCreationStore = create<ModelCreationState & ModelCreationActions>(
  (set, get) => ({
    ...initialState,

    // ── Lifecycle ──────────────────────────────────────────────────────────────

    startCreation: () => {
      const id = mockId("dm");
      set({
        ...initialState,
        active: true,
        mode: "new",
        modelId: id,
        selectedTableIds: new Set(),
        activeSubStep: "events",
        completedSteps: new Set(),
        draftSavedAt: new Date().toISOString(),
      });
      // Pre-fetch semantic models so Step 1 can display them immediately.
      useSemanticModelStore.getState().fetch();
    },

    loadForEdit: (model: DomainModel) => {
      // Extract table names from all entity source tables for entity dropdowns
      const tableNames = model.entities.flatMap((e) =>
        e.sourceTables.map((t) => t.name),
      );

      const events: CreationEvent[] = model.events.map((e) => ({
        id: e.id,
        name: e.name,
        classification: e.classification,
        description: e.description,
        triggers: e.triggerLogic.conditions.map((c) => ({
          id: c.id,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          entity: (c as unknown as Record<string, any>).entity ?? "",
          field: c.field,
          operator: c.operator.toUpperCase().replace(/_/g, " "),
          value: c.value,
        })),
      }));

      const actions: ActionStep[] = model.events.flatMap((e) =>
        e.actions.map((a) => ({
          id: a.id,
          type: a.type,
          icon:
            a.type === "apply_rule" ? "rule"
            : a.type === "update_query" ? "database"
            : a.type === "trigger_event" ? "notifications_active"
            : a.type === "execute_python" ? "code"
            : "webhook",
          label: a.label,
          ruleName: (a.config as Record<string, string>)?.ruleName ?? "",
          ruleConditions: [],
          query: (a.config as Record<string, string>)?.query ?? "",
          eventName: (a.config as Record<string, string>)?.eventName ?? "",
          pythonCode: (a.config as Record<string, string>)?.pythonCode ?? "",
          webhookUrl: (a.config as Record<string, string>)?.webhookUrl ?? "",
          webhookMethod: (a.config as Record<string, string>)?.webhookMethod ?? "POST",
          webhookHeaders: [],
        })),
      );

      set({
        ...initialState,
        active: true,
        mode: "edit",
        modelId: model.id,
        backendId: model.id,
        modelName: model.name,
        industry: model.industry,
        selectedTableIds: new Set(tableNames.map((_, i) => `edit-table-${i}`)),
        selectedTableNames: tableNames,
        events,
        selectedEventId: events[0]?.id ?? null,
        actions,
        draftSavedAt: new Date().toISOString(),
      });
      // Pre-fetch semantic models for entity linking in edit mode too.
      useSemanticModelStore.getState().fetch();
    },

    reset: () => {
      if (_eventsDebounceTimer) {
        clearTimeout(_eventsDebounceTimer);
        _eventsDebounceTimer = null;
      }
      set({ ...initialState, selectedTableIds: new Set(), selectedTableNames: [], activeSubStep: "events", completedSteps: new Set() });
    },

    setStep: (step) => set({ currentStep: step, ...autoDraft() }),

    // ── Step 1 ──────────────────────────────────────────────────────────────────

    setModelName: (name) => set({ modelName: name, ...autoDraft() }),
    setIndustry: (industry) => set({ industry, ...autoDraft() }),
    setSelectedConnection: (id) => set({ selectedConnectionId: id, selectedTableIds: new Set(), ...autoDraft() }),
    setSelectedTableIds: (ids) => set({ selectedTableIds: new Set(ids), ...autoDraft() }),
    toggleTable: (id) => {
      const next = new Set(get().selectedTableIds);
      if (next.has(id)) next.delete(id); else next.add(id);
      set({ selectedTableIds: next, ...autoDraft() });
    },
    setSelectedTableNames: (names) => set({ selectedTableNames: names }),
    setDeployVersion: (version) => set({ deployVersion: version }),

    // ── Backend: Create stub record on Step 1 → Step 2 transition ─────────────

    createInBackend: async () => {
      const s = get();
      // Prevent duplicate creation if already created.
      if (s.backendId) return true;
      // If a creation is already in flight, wait for it instead of starting a new one.
      if (_createInBackendPromise) return _createInBackendPromise;

      const doCreate = async (): Promise<boolean> => {
        // Re-check after awaiting — another caller may have resolved first.
        if (get().backendId) return true;
        set({ saving: true, saveError: null });
        try {
          const state = get();
          const payload = {
            name: state.modelName || "New Domain Model",
            description: "Draft — in progress",
            industry: state.industry || "healthcare",
            status: "draft",
            entities: buildEntitiesPayload(state.modelName, state.selectedTableNames),
            events: [],
            rules: [],
          };
          const res = await apiClient.post<BackendDomainModel>("/domain-models", payload);
          if (!res.success || !res.data) {
            set({ saving: false, saveError: res.message ?? "Failed to create model" });
            return false;
          }
          const realId = String(res.data.id);
          // Register the model in the listing store so the draft banner works.
          const normalized = normalizeDomainModel(res.data);
          useDomainModelerStore.setState((prev) => ({
            data: [...prev.data.filter((d) => d.id !== normalized.id), normalized],
          }));
          set({ backendId: realId, saving: false, ...autoDraft() });
          return true;
        } catch (e) {
          set({ saving: false, saveError: (e as Error).message });
          return false;
        }
      };

      _createInBackendPromise = doCreate();
      try {
        return await _createInBackendPromise;
      } finally {
        _createInBackendPromise = null;
      }
    },

    goToStep2: async () => {
      const v1 = get().validateStep(1);
      if (!v1.valid) return v1;

      // Create the backend record if it doesn't exist yet.
      if (!get().backendId) {
        const ok = await get().createInBackend();
        if (!ok) return { valid: false, message: get().saveError ?? "Failed to save model" };
      }

      get().markStepComplete(1);
      set({ currentStep: 2, ...autoDraft() });
      return { valid: true, message: "" };
    },

    // ── Step 2 ──────────────────────────────────────────────────────────────────

    addEvent: () => {
      const id = mockId("evt");
      set((s) => ({
        events: [...s.events, { id, name: "NewEvent", classification: "business", description: "", triggers: [] }],
        selectedEventId: id,
        ...autoDraft(),
      }));
      get()._scheduleEventsSave();
      return id;
    },

    updateEvent: (id, updates) => {
      set((s) => ({ events: s.events.map((e) => (e.id === id ? { ...e, ...updates } : e)), ...autoDraft() }));
      get()._scheduleEventsSave();
    },

    removeEvent: (id) => {
      set((s) => ({
        events: s.events.filter((e) => e.id !== id),
        selectedEventId: s.selectedEventId === id ? null : s.selectedEventId,
        ...autoDraft(),
      }));
      get()._scheduleEventsSave();
    },

    selectEvent: (id) => set({ selectedEventId: id }),

    addTriggerToEvent: (eventId) => {
      set((s) => ({
        events: s.events.map((e) =>
          e.id === eventId
            ? { ...e, triggers: [...e.triggers, { id: mockId("tr"), entity: "", field: "", operator: "EQUALS", value: "" }] }
            : e,
        ),
        ...autoDraft(),
      }));
      get()._scheduleEventsSave();
    },

    updateTrigger: (eventId, triggerId, field, value) => {
      set((s) => ({
        events: s.events.map((e) =>
          e.id === eventId
            ? { ...e, triggers: e.triggers.map((t) => (t.id === triggerId ? { ...t, [field]: value } : t)) }
            : e,
        ),
        ...autoDraft(),
      }));
      get()._scheduleEventsSave();
    },

    removeTrigger: (eventId, triggerId) => {
      set((s) => ({
        events: s.events.map((e) =>
          e.id === eventId
            ? { ...e, triggers: e.triggers.filter((t) => t.id !== triggerId) }
            : e,
        ),
        ...autoDraft(),
      }));
      get()._scheduleEventsSave();
    },

    addAction: (type, icon, label) => {
      set((s) => ({
        actions: [...s.actions, { id: mockId("act"), type, icon, label, ruleConditions: [], webhookHeaders: [] }],
        ...autoDraft(),
      }));
      get()._scheduleEventsSave();
    },

    updateAction: (id, updates) => {
      set((s) => ({ actions: s.actions.map((a) => (a.id === id ? { ...a, ...updates } : a)), ...autoDraft() }));
      get()._scheduleEventsSave();
    },

    removeAction: (id) => {
      set((s) => ({ actions: s.actions.filter((a) => a.id !== id), ...autoDraft() }));
      get()._scheduleEventsSave();
    },

    // Rule conditions
    addRuleCondition: (actionId) => {
      set((s) => ({
        actions: s.actions.map((a) =>
          a.id === actionId
            ? { ...a, ruleConditions: [...(a.ruleConditions ?? []), { id: mockId("rc"), entity: "", field: "", operator: "EQUALS", value: "" }] }
            : a,
        ),
        ...autoDraft(),
      }));
      get()._scheduleEventsSave();
    },

    updateRuleCondition: (actionId, condId, field, value) => {
      set((s) => ({
        actions: s.actions.map((a) =>
          a.id === actionId
            ? { ...a, ruleConditions: (a.ruleConditions ?? []).map((c) => (c.id === condId ? { ...c, [field]: value } : c)) }
            : a,
        ),
        ...autoDraft(),
      }));
      get()._scheduleEventsSave();
    },

    removeRuleCondition: (actionId, condId) => {
      set((s) => ({
        actions: s.actions.map((a) =>
          a.id === actionId
            ? { ...a, ruleConditions: (a.ruleConditions ?? []).filter((c) => c.id !== condId) }
            : a,
        ),
        ...autoDraft(),
      }));
      get()._scheduleEventsSave();
    },

    // Webhook headers
    addWebhookHeader: (actionId) => {
      set((s) => ({
        actions: s.actions.map((a) =>
          a.id === actionId
            ? { ...a, webhookHeaders: [...(a.webhookHeaders ?? []), { key: "", value: "" }] }
            : a,
        ),
        ...autoDraft(),
      }));
      get()._scheduleEventsSave();
    },

    updateWebhookHeader: (actionId, index, key, value) => {
      set((s) => ({
        actions: s.actions.map((a) =>
          a.id === actionId
            ? { ...a, webhookHeaders: (a.webhookHeaders ?? []).map((h, i) => (i === index ? { key, value } : h)) }
            : a,
        ),
        ...autoDraft(),
      }));
      get()._scheduleEventsSave();
    },

    removeWebhookHeader: (actionId, index) => {
      set((s) => ({
        actions: s.actions.map((a) =>
          a.id === actionId
            ? { ...a, webhookHeaders: (a.webhookHeaders ?? []).filter((_, i) => i !== index) }
            : a,
        ),
        ...autoDraft(),
      }));
      get()._scheduleEventsSave();
    },

    // ── Auto-save helpers ───────────────────────────────────────────────────────

    _scheduleEventsSave: () => {
      const { backendId } = get();
      if (!backendId) return; // no backend record yet; nothing to save
      if (_eventsDebounceTimer) clearTimeout(_eventsDebounceTimer);
      _eventsDebounceTimer = setTimeout(() => {
        _eventsDebounceTimer = null;
        get()._flushEventsSave();
      }, EVENTS_DEBOUNCE_MS);
    },

    _flushEventsSave: async () => {
      const s = get();
      if (!s.backendId) return;
      try {
        const payload = buildEventsPayload(s.events, s.actions);
        const res = await apiClient.put<BackendDomainModel>(
          `/domain-models/${s.backendId}/events`,
          payload,
        );
        if (res.success && res.data) {
          const normalized = normalizeDomainModel(res.data);
          get()._pushToListing(normalized);
          set(autoDraft());
        }
      } catch {
        // Auto-save failures are silent; they don't interrupt the user.
      }
    },

    // ── Sub-step & completed steps ──────────────────────────────────────────────

    setActiveSubStep: (sub) => set({ activeSubStep: sub, ...autoDraft() }),

    markStepComplete: (step) =>
      set((s) => {
        const next = new Set(s.completedSteps);
        next.add(step);
        return { completedSteps: next };
      }),

    // ── Validation ──────────────────────────────────────────────────────────────

    validateStep: (step) => {
      const s = get();
      switch (step) {
        case 1:
          if (!s.modelName.trim()) return { valid: false, message: "Model name is required" };
          if (s.mode === "new" && s.selectedTableIds.size === 0)
            return { valid: false, message: "Select at least 1 table" };
          return { valid: true, message: "" };
        case 2: {
          if (s.events.length === 0) return { valid: false, message: "Create at least 1 event" };
          const emptyName = s.events.find((e) => !e.name.trim());
          if (emptyName) return { valid: false, message: "All events must have a name" };
          if (s.actions.length === 0) return { valid: false, message: "Add at least 1 action" };
          return { valid: true, message: "" };
        }
        default:
          return { valid: true, message: "" };
      }
    },

    // ── Listing sync ────────────────────────────────────────────────────────────

    _pushToListing: (model: DomainModel) => {
      const dmStore = useDomainModelerStore.getState();
      const existing = dmStore.data.find((m) => m.id === model.id);
      if (existing) {
        useDomainModelerStore.setState((prev) => ({
          data: prev.data.map((d) => (d.id === model.id ? model : d)),
          selectedItem: prev.selectedItem?.id === model.id ? model : prev.selectedItem,
        }));
      } else {
        useDomainModelerStore.setState((prev) => ({ data: [...prev.data, model] }));
      }
    },

    // ── Save draft ──────────────────────────────────────────────────────────────

    saveDraft: async () => {
      // Ensure the backend record exists BEFORE setting saving=true,
      // because createInBackend() also uses the saving flag as a guard.
      if (!get().backendId) {
        const ok = await get().createInBackend();
        if (!ok) {
          return;
        }
      }

      set({ saving: true, saveError: null });

      const s = get();
      const backendId = s.backendId!;

      // Cancel any pending debounce.
      if (_eventsDebounceTimer) {
        clearTimeout(_eventsDebounceTimer);
        _eventsDebounceTimer = null;
      }

      // Save entities.
      const entitiesPayload = buildEntitiesPayload(s.modelName, s.selectedTableNames);
      if (entitiesPayload.length > 0) {
        await apiClient.put(`/domain-models/${backendId}/entities`, entitiesPayload);
      }

      // Save events.
      const eventsPayload = buildEventsPayload(s.events, s.actions);
      await apiClient.put(`/domain-models/${backendId}/events`, eventsPayload);

      // Update model metadata (keep status as draft).
      await apiClient.put(`/domain-models/${backendId}`, {
        name: s.modelName,
        description: "Draft — in progress",
        industry: s.industry,
      });

      set({ saving: false, ...autoDraft() });
    },

    // ── Deploy ──────────────────────────────────────────────────────────────────

    deploy: async () => {
      // Prevent double-deploy if already in progress.
      if (get().saving) return { valid: false, message: "Deploy already in progress" };

      for (const step of [1, 2] as CreationStep[]) {
        const result = get().validateStep(step);
        if (!result.valid) return result;
      }

      // Ensure the backend record exists BEFORE setting saving=true,
      // because createInBackend() also uses the saving flag as a guard.
      if (!get().backendId) {
        const ok = await get().createInBackend();
        if (!ok) {
          return { valid: false, message: get().saveError ?? "Failed to save model" };
        }
      }

      set({ saving: true, saveError: null });

      const s = get();
      const backendId = s.backendId!;

      // Cancel any pending debounce before the final flush.
      if (_eventsDebounceTimer) {
        clearTimeout(_eventsDebounceTimer);
        _eventsDebounceTimer = null;
      }

      // Save entities.
      const entitiesPayload = buildEntitiesPayload(s.modelName, s.selectedTableNames);
      if (entitiesPayload.length > 0) {
        const entRes = await apiClient.put<BackendDomainModel>(
          `/domain-models/${backendId}/entities`,
          entitiesPayload,
        );
        if (!entRes.success) {
          set({ saving: false, saveError: entRes.message });
          return { valid: false, message: entRes.message ?? "Failed to save entities" };
        }
      }

      // Save events (final flush).
      const eventsPayload = buildEventsPayload(s.events, s.actions);
      const evtRes = await apiClient.put<BackendDomainModel>(
        `/domain-models/${backendId}/events`,
        eventsPayload,
      );
      if (!evtRes.success) {
        set({ saving: false, saveError: evtRes.message });
        return { valid: false, message: evtRes.message ?? "Failed to save events" };
      }

      // Update model and set the deploy version.
      await apiClient.put<BackendDomainModel>(`/domain-models/${backendId}`, {
        name: s.modelName,
        description: s.modelName,
        industry: s.industry,
        version: s.deployVersion.trim() || "1.0.0",
        status: "active",
      });

      set({ deployed: true, saving: false, ...autoDraft() });
      return { valid: true, message: "Model deployed successfully!" };
    },
  }),
);
