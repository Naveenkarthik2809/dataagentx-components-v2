/**
 * Model Creation Store — Manages the new model creation wizard state.
 * All state is local-first (Zustand). Auto-drafts on every mutation.
 * On saveDraft/deploy, pushes the model into the domain modeler store.
 */

import { create } from "zustand";
import { mockId } from "@/lib/mock/generators/helpers";
import { useDomainModelerStore } from "./domain-modeler-store";
import type {
  DomainModel, DomainEvent, EventAction, ActionType,
  EventClassification, ConditionOperator, DatabaseType,
  SourceTable, Entity,
} from "@/lib/mock/generators";

// ── Types ───────────────────────────────────────────────────────────────────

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
  modelId: string | null;
  modelName: string;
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
}

interface ModelCreationActions {
  startCreation: () => void;
  loadForEdit: (model: DomainModel) => void;
  reset: () => void;
  setStep: (step: CreationStep) => void;
  setModelName: (name: string) => void;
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
  saveDraft: () => void;
  deploy: () => { valid: boolean; message: string };
  _pushToListing: (status: "draft" | "deployed") => void;
}

const initialState: ModelCreationState = {
  active: false,
  mode: "new",
  currentStep: 1,
  activeSubStep: "events",
  completedSteps: new Set(),
  modelId: null,
  modelName: "New Domain Model",
  selectedConnectionId: null,
  selectedTableIds: new Set(),
  selectedTableNames: [],
  events: [],
  selectedEventId: null,
  actions: [],
  draftSavedAt: null,
  deployed: false,
  deployVersion: "1.0.0",
};

const autoDraft = () => ({ draftSavedAt: new Date().toISOString() });

export const useModelCreationStore = create<ModelCreationState & ModelCreationActions>(
  (set, get) => ({
    ...initialState,

    startCreation: () => {
      const id = mockId("dm");
      set({ ...initialState, active: true, mode: "new", modelId: id, selectedTableIds: new Set(), activeSubStep: "events", completedSteps: new Set(), draftSavedAt: new Date().toISOString() });
    },
    loadForEdit: (model: DomainModel) => {
      const events: CreationEvent[] = model.events.map((e) => ({
        id: e.id,
        name: e.name,
        classification: e.classification,
        description: e.description,
        triggers: e.triggerLogic.conditions.map((c) => ({
          id: c.id,
          entity: "",
          field: c.field,
          operator: c.operator.toUpperCase().replace(/_/g, " "),
          value: c.value,
        })),
      }));

      // Actions are stored on events in the domain model — flatten them all
      const actions: ActionStep[] = model.events.flatMap((e) =>
        e.actions.map((a) => ({
          id: a.id,
          type: a.type,
          icon: a.type === "apply_rule" ? "rule"
            : a.type === "update_query" ? "database"
            : a.type === "trigger_event" ? "notifications_active"
            : a.type === "execute_python" ? "code"
            : "webhook",
          label: a.label,
          ruleName: (a.config as any)?.ruleName ?? "",
          ruleConditions: [],
          query: (a.config as any)?.query ?? "",
          eventName: (a.config as any)?.eventName ?? "",
          pythonCode: (a.config as any)?.pythonCode ?? "",
          webhookUrl: (a.config as any)?.webhookUrl ?? "",
          webhookMethod: (a.config as any)?.webhookMethod ?? "POST",
          webhookHeaders: [],
        })),
      );

      set({
        ...initialState,
        active: true,
        mode: "edit",
        modelId: model.id,
        modelName: model.name,
        selectedTableIds: new Set(),
        events,
        selectedEventId: events[0]?.id ?? null,
        actions,
        draftSavedAt: new Date().toISOString(),
      });
    },
    reset: () => set({ ...initialState, selectedTableIds: new Set(), selectedTableNames: [], activeSubStep: "events", completedSteps: new Set() }),
    setStep: (step) => set({ currentStep: step, ...autoDraft() }),

    // Step 1
    setModelName: (name) => set({ modelName: name, ...autoDraft() }),
    setSelectedConnection: (id) => set({ selectedConnectionId: id, selectedTableIds: new Set(), ...autoDraft() }),
    setSelectedTableIds: (ids) => set({ selectedTableIds: new Set(ids), ...autoDraft() }),
    toggleTable: (id) => {
      const next = new Set(get().selectedTableIds);
      if (next.has(id)) next.delete(id); else next.add(id);
      set({ selectedTableIds: next, ...autoDraft() });
    },
    setSelectedTableNames: (names) => set({ selectedTableNames: names }),
    setDeployVersion: (version) => set({ deployVersion: version }),

    // Step 2
    addEvent: () => {
      const id = mockId("evt");
      set((s) => ({
        events: [...s.events, { id, name: "NewEvent", classification: "business", description: "", triggers: [] }],
        selectedEventId: id, ...autoDraft(),
      }));
      return id;
    },
    updateEvent: (id, updates) => set((s) => ({
      events: s.events.map((e) => (e.id === id ? { ...e, ...updates } : e)), ...autoDraft(),
    })),
    removeEvent: (id) => set((s) => ({
      events: s.events.filter((e) => e.id !== id),
      selectedEventId: s.selectedEventId === id ? null : s.selectedEventId, ...autoDraft(),
    })),
    selectEvent: (id) => set({ selectedEventId: id }),
    addTriggerToEvent: (eventId) => set((s) => ({
      events: s.events.map((e) => e.id === eventId
        ? { ...e, triggers: [...e.triggers, { id: mockId("tr"), entity: "", field: "", operator: "EQUALS", value: "" }] } : e),
      ...autoDraft(),
    })),
    updateTrigger: (eventId, triggerId, field, value) => set((s) => ({
      events: s.events.map((e) => e.id === eventId
        ? { ...e, triggers: e.triggers.map((t) => (t.id === triggerId ? { ...t, [field]: value } : t)) } : e),
      ...autoDraft(),
    })),
    removeTrigger: (eventId, triggerId) => set((s) => ({
      events: s.events.map((e) => e.id === eventId
        ? { ...e, triggers: e.triggers.filter((t) => t.id !== triggerId) } : e),
      ...autoDraft(),
    })),

    // Step 3
    addAction: (type, icon, label) => set((s) => ({
      actions: [...s.actions, { id: mockId("act"), type, icon, label, ruleConditions: [], webhookHeaders: [] }],
      ...autoDraft(),
    })),
    updateAction: (id, updates) => set((s) => ({
      actions: s.actions.map((a) => (a.id === id ? { ...a, ...updates } : a)), ...autoDraft(),
    })),
    removeAction: (id) => set((s) => ({
      actions: s.actions.filter((a) => a.id !== id), ...autoDraft(),
    })),

    // Rule conditions for apply_rule actions
    addRuleCondition: (actionId) => set((s) => ({
      actions: s.actions.map((a) => a.id === actionId
        ? { ...a, ruleConditions: [...(a.ruleConditions ?? []), { id: mockId("rc"), entity: "", field: "", operator: "EQUALS", value: "" }] } : a),
      ...autoDraft(),
    })),
    updateRuleCondition: (actionId, condId, field, value) => set((s) => ({
      actions: s.actions.map((a) => a.id === actionId
        ? { ...a, ruleConditions: (a.ruleConditions ?? []).map((c) => (c.id === condId ? { ...c, [field]: value } : c)) } : a),
      ...autoDraft(),
    })),
    removeRuleCondition: (actionId, condId) => set((s) => ({
      actions: s.actions.map((a) => a.id === actionId
        ? { ...a, ruleConditions: (a.ruleConditions ?? []).filter((c) => c.id !== condId) } : a),
      ...autoDraft(),
    })),

    // Webhook headers
    addWebhookHeader: (actionId) => set((s) => ({
      actions: s.actions.map((a) => a.id === actionId
        ? { ...a, webhookHeaders: [...(a.webhookHeaders ?? []), { key: "", value: "" }] } : a),
      ...autoDraft(),
    })),
    updateWebhookHeader: (actionId, index, key, value) => set((s) => ({
      actions: s.actions.map((a) => a.id === actionId
        ? { ...a, webhookHeaders: (a.webhookHeaders ?? []).map((h, i) => (i === index ? { key, value } : h)) } : a),
      ...autoDraft(),
    })),
    removeWebhookHeader: (actionId, index) => set((s) => ({
      actions: s.actions.map((a) => a.id === actionId
        ? { ...a, webhookHeaders: (a.webhookHeaders ?? []).filter((_, i) => i !== index) } : a),
      ...autoDraft(),
    })),

    // Sub-step & completed steps
    setActiveSubStep: (sub) => set({ activeSubStep: sub, ...autoDraft() }),
    markStepComplete: (step) => set((s) => {
      const next = new Set(s.completedSteps);
      next.add(step);
      return { completedSteps: next };
    }),

    // Validation
    validateStep: (step) => {
      const s = get();
      switch (step) {
        case 1:
          if (!s.modelName.trim()) return { valid: false, message: "Model name is required" };
          // In edit mode, tables may already exist on the model
          if (s.mode === "new" && s.selectedTableIds.size === 0) return { valid: false, message: "Select at least 1 table" };
          return { valid: true, message: "" };
        case 2:
          if (s.events.length === 0) return { valid: false, message: "Create at least 1 event" };
          const emptyName = s.events.find((e) => !e.name.trim());
          if (emptyName) return { valid: false, message: "All events must have a name" };
          if (s.actions.length === 0) return { valid: false, message: "Add at least 1 action" };
          return { valid: true, message: "" };
        default:
          return { valid: true, message: "" };
      }
    },

    // Push model to the domain modeler listing store
    _pushToListing: (status) => {
      const s = get();
      const dmStore = useDomainModelerStore.getState();
      const existing = dmStore.data.find((m) => m.id === s.modelId);
      const now = new Date().toISOString();

      // Convert creation actions → DomainModel EventAction[]
      const domainActions: EventAction[] = s.actions.map((a, i) => ({
        id: a.id,
        type: a.type as ActionType,
        label: a.label,
        config: {
          ...(a.ruleName ? { ruleName: a.ruleName } : {}),
          ...(a.query ? { query: a.query } : {}),
          ...(a.eventName ? { eventName: a.eventName } : {}),
          ...(a.pythonCode ? { pythonCode: a.pythonCode } : {}),
          ...(a.webhookUrl ? { webhookUrl: a.webhookUrl, webhookMethod: a.webhookMethod } : {}),
        },
        order: i + 1,
      }));

      // Convert creation events → DomainModel DomainEvent[]
      const domainEvents: DomainEvent[] = s.events.map((e) => {
        // Preserve existing event data if editing
        const existingEvent = existing?.events.find((ex) => ex.id === e.id);
        return {
          id: e.id,
          name: e.name,
          classification: e.classification as EventClassification,
          description: e.description,
          version: existingEvent?.version ?? "1.0",
          dataSelection: existingEvent?.dataSelection ?? [],
          triggerLogic: {
            id: existingEvent?.triggerLogic.id ?? mockId("cg"),
            logicalOperator: "AND" as const,
            conditions: e.triggers.map((t) => ({
              id: t.id,
              field: t.field,
              operator: (t.operator.toLowerCase().replace(/\s+/g, "_") as ConditionOperator),
              value: t.value,
            })),
          },
          // Attach all actions to the first event (or distribute as needed)
          actions: existingEvent?.actions ?? [],
        };
      });

      // Attach creation actions to the first event (matching how view pages read them)
      if (domainEvents.length > 0 && domainActions.length > 0) {
        domainEvents[0] = { ...domainEvents[0], actions: domainActions };
      }

      // Build entities from selected tables (new mode) or preserve existing
      let entities: Entity[] = existing?.entities ?? [];
      if (s.mode === "new" && s.selectedTableIds.size > 0) {
        const tableIds = Array.from(s.selectedTableIds) as string[];
        const tableNames = s.selectedTableNames.length > 0 ? s.selectedTableNames : tableIds.map((tid) => tid.replace(/^tbl-[^-]+-/, "table_"));
        const sourceTables: SourceTable[] = tableIds.map((tid, i) => ({
          id: tid,
          name: tableNames[i] ?? tid.replace(/^tbl-[^-]+-/, "table_"),
          databaseType: "PostgreSQL" as DatabaseType,
          columnCount: 12,
          linkedSemanticModelId: null,
        }));
        entities = [{
          id: mockId("ent"),
          name: s.modelName || "Default Entity",
          description: "Auto-generated entity from selected tables",
          sourceTables,
        }];
      }

      const model: DomainModel = {
        id: s.modelId ?? mockId("dm"),
        name: s.modelName || "Untitled Model",
        description: status === "draft"
          ? "Draft — in progress"
          : `Domain model with ${s.events.length} events and ${s.actions.length} actions`,
        industry: existing?.industry ?? "healthcare",
        version: s.deployVersion || existing?.version || (status === "draft" ? "0.1.0" : "1.0.0"),
        icon: existing?.icon ?? "domain",
        tags: status === "draft" ? ["DRAFT"] : (existing?.tags.filter((t) => t !== "DRAFT") ?? ["DEPLOYED"]),
        entities,
        events: domainEvents,
        rules: existing?.rules ?? [],
        semanticModels: existing?.semanticModels ?? [],
        versionHistory: existing?.versionHistory ?? [],
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };

      if (existing) {
        dmStore.update(model.id, model);
      } else {
        useDomainModelerStore.setState((prev) => ({ data: [...prev.data, model] }));
      }
    },

    saveDraft: () => {
      set(autoDraft());
      get()._pushToListing("draft");
    },

    deploy: () => {
      for (const step of [1, 2] as CreationStep[]) {
        const result = get().validateStep(step);
        if (!result.valid) return result;
      }
      set({ deployed: true, ...autoDraft() });
      get()._pushToListing("deployed");
      // Reset store so next creation starts fresh
      setTimeout(() => get().reset(), 0);
      return { valid: true, message: "Model deployed successfully!" };
    },
  }),
);
