/**
 * Semantic Architect — Zustand store.
 * Single store managing dashboard, wizard navigation, and all six step states.
 */

import { create } from "zustand";
import type {
  DataModel,
  ActivityEntry,
  DataSourceConnection,
  SchemaTable,
  MappedEntity,
  GovernanceTagType,
  Relationship,
  JoinType,
  Cardinality,
  ValidationRule,
  RuleStatus,
  Metric,
  AggregationType,
  MetricDataType,
  RlsRule,
  RoleAssignment,
  ColumnMasking,
  MaskingPattern,
  WizardStep,
} from "@/lib/semantic-architect/types";
import {
  featuredModel,
  models,
  activityFeed,
  connections,
  tables,
  mappedEntities,
  relationships,
  rules,
  metrics,
  rlsRules,
  roleAssignments,
  columnMaskings,
} from "@/lib/semantic-architect/mock-data";

// ── Store Interface ─────────────────────────────────────────────────────────

type SemanticModelSortBy = "nameAsc" | "nameDesc";

interface SemanticArchitectState {
  // Dashboard
  featuredModel: DataModel;
  models: DataModel[];
  activityFeed: ActivityEntry[];

  // Dashboard search & sort
  searchQuery: string;
  sortBy: SemanticModelSortBy;

  // Draft & stage tracking
  draftSavedAt: string | null;
  completedSteps: Set<WizardStep>;

  // Wizard navigation
  currentStep: WizardStep;
  stepsVisited: Set<WizardStep>;

  // Step 1: Tables
  connections: DataSourceConnection[];
  activeConnectionId: string;
  tables: SchemaTable[];

  // Step 2: Mapping
  schemaSearchQuery: string;
  mappedEntities: MappedEntity[];
  mappingActiveTab: "calculation" | "properties" | "governance";
  selectedMappedEntityId: string | null;

  // Step 3: Relations
  relationships: Relationship[];
  selectedRelationshipId: string | null;

  // Step 4: Rules
  rules: ValidationRule[];
  selectedRuleId: string | null;
  ruleActiveTab: "visual" | "sql" | "ai";

  // Step 5: Metrics
  metrics: Metric[];
  selectedMetricId: string | null;
  metricFilterQuery: string;
  metricPreviewExpanded: boolean;

  // Step 6: Security
  rlsRules: RlsRule[];
  roleAssignments: RoleAssignment[];
  columnMaskings: ColumnMasking[];
}

interface SemanticArchitectActions {
  // Dashboard search & sort
  setSearchQuery: (query: string) => void;
  setSortBy: (sort: SemanticModelSortBy) => void;

  // Draft & stage tracking
  saveDraft: () => void;
  markStepComplete: (step: WizardStep) => void;
  isStepAccessible: (step: WizardStep) => boolean;
  deployModel: (name: string) => void;

  // Wizard navigation
  setStep: (step: WizardStep) => void;
  nextStep: () => void;
  prevStep: () => void;

  // Step 1
  setActiveConnection: (id: string) => void;
  toggleTableSelection: (id: string) => void;
  addConnection: (name: string) => void;

  // Step 2
  setSchemaSearchQuery: (query: string) => void;
  setMappingActiveTab: (tab: "calculation" | "properties" | "governance") => void;
  toggleGovernanceTag: (entityId: string, tag: GovernanceTagType) => void;
  updateMappedEntity: (id: string, updates: Partial<MappedEntity>) => void;
  addMappedEntity: (entity: Omit<MappedEntity, "id">) => void;
  removeMappedEntity: (id: string) => void;
  selectMappedEntity: (id: string | null) => void;

  // Step 3
  selectRelationship: (id: string | null) => void;
  updateRelationshipJoinType: (id: string, joinType: JoinType) => void;
  updateRelationshipAlias: (id: string, alias: string) => void;
  updateRelationshipKeys: (id: string, primaryKey: string, foreignKey: string) => void;
  updateRelationship: (id: string, updates: Partial<Relationship>) => void;
  addRelationship: (rel: Omit<Relationship, "id">) => void;
  removeRelationship: (id: string) => void;

  // Step 4
  selectRule: (id: string | null) => void;
  setRuleActiveTab: (tab: "visual" | "sql" | "ai") => void;
  updateRuleSqlExpression: (id: string, sql: string) => void;
  updateRule: (id: string, updates: Partial<ValidationRule>) => void;
  addRule: (rule: Omit<ValidationRule, "id">) => void;
  removeRule: (id: string) => void;

  // Step 5
  selectMetric: (id: string | null) => void;
  setMetricFilterQuery: (query: string) => void;
  toggleMetricPreview: () => void;
  updateMetric: (id: string, updates: Partial<Metric>) => void;
  addMetric: (metric: Omit<Metric, "id">) => void;
  removeMetric: (id: string) => void;

  // Step 6
  toggleRoleEntityAccess: (role: string, entity: string) => void;
  updateColumnMasking: (column: string, entity: string, pattern: MaskingPattern) => void;
  addRlsRule: (rule: Omit<RlsRule, "id">) => void;
  removeRlsRule: (id: string) => void;
  updateRlsRule: (id: string, updates: Partial<RlsRule>) => void;

  // Deployment
  getStepValidation: () => { valid: boolean; pending: string[] };
}

type SemanticArchitectStore = SemanticArchitectState & SemanticArchitectActions;

// ── Store ───────────────────────────────────────────────────────────────────

export const useSemanticArchitectStore = create<SemanticArchitectStore>((set) => ({
  // ── Initial State ───────────────────────────────────────────────────────

  // Dashboard
  featuredModel,
  models,
  activityFeed,

  // Dashboard search & sort
  searchQuery: "",
  sortBy: "nameAsc",

  // Draft & stage tracking
  draftSavedAt: null,
  completedSteps: new Set<WizardStep>(),

  // Wizard navigation
  currentStep: 1,
  stepsVisited: new Set<WizardStep>([1]),

  // Step 1: Tables
  connections,
  activeConnectionId: "conn-001",
  tables,

  // Step 2: Mapping
  schemaSearchQuery: "",
  mappedEntities,
  mappingActiveTab: "calculation",
  selectedMappedEntityId: null,

  // Step 3: Relations
  relationships,
  selectedRelationshipId: null,

  // Step 4: Rules
  rules,
  selectedRuleId: null,
  ruleActiveTab: "visual",

  // Step 5: Metrics
  metrics,
  selectedMetricId: null,
  metricFilterQuery: "",
  metricPreviewExpanded: false,

  // Step 6: Security
  rlsRules,
  roleAssignments,
  columnMaskings,

  // ── Actions ─────────────────────────────────────────────────────────────

  // Dashboard search & sort
  setSearchQuery: (query) => set({ searchQuery: query }),
  setSortBy: (sort) => set({ sortBy: sort }),

  // Draft & stage tracking
  saveDraft: () => set({ draftSavedAt: new Date().toISOString() }),

  markStepComplete: (step) =>
    set((s) => {
      const updated = new Set(s.completedSteps);
      updated.add(step);
      return { completedSteps: updated };
    }),

  isStepAccessible: (step) => {
    const s = useSemanticArchitectStore.getState();
    if (step === 1) return true;
    const prevStep = (step - 1) as WizardStep;
    return s.completedSteps.has(prevStep) || s.stepsVisited.has(step);
  },

  deployModel: (name) =>
    set((s) => {
      const newModel: DataModel = {
        id: `model-${Date.now()}`,
        name: name || "Deployed Model",
        version: "v1.0.0",
        status: "active",
        team: "Current Team",
        lastActivity: "Just now",
        entityCount: s.mappedEntities.length,
        description: `Deployed model with ${s.tables.filter((t) => t.selected).length} tables, ${s.mappedEntities.length} entities, ${s.relationships.length} relationships.`,
        action: "MANAGE",
      };
      return {
        models: [newModel, ...s.models],
        draftSavedAt: null,
        completedSteps: new Set<WizardStep>(),
        currentStep: 1 as WizardStep,
        stepsVisited: new Set<WizardStep>([1]),
      };
    }),

  // Wizard navigation
  setStep: (step) =>
    set((s) => ({
      currentStep: Math.max(1, Math.min(7, step)) as WizardStep,
      stepsVisited: new Set([...s.stepsVisited, Math.max(1, Math.min(7, step)) as WizardStep]),
    })),

  nextStep: () =>
    set((s) => {
      const next = Math.min(s.currentStep + 1, 7) as WizardStep;
      return {
        currentStep: next,
        stepsVisited: new Set([...s.stepsVisited, next]),
      };
    }),

  prevStep: () =>
    set((s) => ({
      currentStep: Math.max(s.currentStep - 1, 1) as WizardStep,
    })),

  // Step 1
  setActiveConnection: (id) => set({ activeConnectionId: id }),

  toggleTableSelection: (id) =>
    set((s) => ({
      tables: s.tables.map((t) =>
        t.id === id ? { ...t, selected: !t.selected } : t,
      ),
    })),

  addConnection: (name) =>
    set((s) => ({
      connections: [
        ...s.connections.filter((c) => c.id !== "conn-add"),
        { id: `conn-${Date.now()}`, name, isActive: false },
        { id: "conn-add", name: "+ Add Connection", isActive: false },
      ],
    })),

  // Step 2
  setSchemaSearchQuery: (query) => set({ schemaSearchQuery: query }),

  setMappingActiveTab: (tab) => set({ mappingActiveTab: tab }),

  selectMappedEntity: (id) => set({ selectedMappedEntityId: id }),

  toggleGovernanceTag: (entityId, tag) =>
    set((s) => ({
      mappedEntities: s.mappedEntities.map((e) => {
        if (e.id !== entityId) return e;
        const has = e.governanceTags.includes(tag);
        return {
          ...e,
          governanceTags: has
            ? e.governanceTags.filter((t) => t !== tag)
            : [...e.governanceTags, tag],
        };
      }),
    })),

  updateMappedEntity: (id, updates) =>
    set((s) => ({
      mappedEntities: s.mappedEntities.map((e) =>
        e.id === id ? { ...e, ...updates } : e,
      ),
    })),

  addMappedEntity: (entity) =>
    set((s) => ({
      mappedEntities: [
        ...s.mappedEntities,
        { ...entity, id: `me-${Date.now()}` },
      ],
    })),

  removeMappedEntity: (id) =>
    set((s) => ({
      mappedEntities: s.mappedEntities.filter((e) => e.id !== id),
      selectedMappedEntityId:
        s.selectedMappedEntityId === id ? null : s.selectedMappedEntityId,
    })),

  // Step 3
  selectRelationship: (id) => set({ selectedRelationshipId: id }),

  updateRelationshipJoinType: (id, joinType) =>
    set((s) => ({
      relationships: s.relationships.map((r) =>
        r.id === id ? { ...r, joinType } : r,
      ),
    })),

  updateRelationshipAlias: (id, alias) =>
    set((s) => ({
      relationships: s.relationships.map((r) =>
        r.id === id ? { ...r, alias } : r,
      ),
    })),

  updateRelationshipKeys: (id, primaryKey, foreignKey) =>
    set((s) => ({
      relationships: s.relationships.map((r) =>
        r.id === id ? { ...r, primaryKey, foreignKey } : r,
      ),
    })),

  updateRelationship: (id, updates) =>
    set((s) => ({
      relationships: s.relationships.map((r) =>
        r.id === id ? { ...r, ...updates } : r,
      ),
    })),

  addRelationship: (rel) =>
    set((s) => ({
      relationships: [
        ...s.relationships,
        { ...rel, id: `rel-${Date.now()}` },
      ],
    })),

  removeRelationship: (id) =>
    set((s) => ({
      relationships: s.relationships.filter((r) => r.id !== id),
      selectedRelationshipId:
        s.selectedRelationshipId === id ? null : s.selectedRelationshipId,
    })),

  // Step 4
  selectRule: (id) => set({ selectedRuleId: id }),

  setRuleActiveTab: (tab) => set({ ruleActiveTab: tab }),

  updateRuleSqlExpression: (id, sql) =>
    set((s) => ({
      rules: s.rules.map((r) =>
        r.id === id ? { ...r, sqlExpression: sql } : r,
      ),
    })),

  updateRule: (id, updates) =>
    set((s) => ({
      rules: s.rules.map((r) =>
        r.id === id ? { ...r, ...updates } : r,
      ),
    })),

  addRule: (rule) =>
    set((s) => ({
      rules: [
        ...s.rules,
        { ...rule, id: `rule-${Date.now()}` },
      ],
    })),

  removeRule: (id) =>
    set((s) => ({
      rules: s.rules.filter((r) => r.id !== id),
      selectedRuleId: s.selectedRuleId === id ? null : s.selectedRuleId,
    })),

  // Step 5
  selectMetric: (id) => set({ selectedMetricId: id }),

  setMetricFilterQuery: (query) => set({ metricFilterQuery: query }),

  toggleMetricPreview: () =>
    set((s) => ({ metricPreviewExpanded: !s.metricPreviewExpanded })),

  updateMetric: (id, updates) =>
    set((s) => ({
      metrics: s.metrics.map((m) =>
        m.id === id ? { ...m, ...updates } : m,
      ),
    })),

  addMetric: (metric) =>
    set((s) => ({
      metrics: [
        ...s.metrics,
        { ...metric, id: `metric-${Date.now()}` },
      ],
    })),

  removeMetric: (id) =>
    set((s) => ({
      metrics: s.metrics.filter((m) => m.id !== id),
      selectedMetricId: s.selectedMetricId === id ? null : s.selectedMetricId,
    })),

  // Step 6
  toggleRoleEntityAccess: (role, entity) =>
    set((s) => ({
      roleAssignments: s.roleAssignments.map((ra) => {
        if (ra.role !== role) return ra;
        return {
          ...ra,
          entities: ra.entities.map((e) =>
            e.name === entity ? { ...e, enabled: !e.enabled } : e,
          ),
        };
      }),
    })),

  updateColumnMasking: (column, entity, pattern) =>
    set((s) => {
      const exists = s.columnMaskings.some(
        (cm) => cm.column === column && cm.entity === entity,
      );
      if (exists) {
        return {
          columnMaskings: s.columnMaskings.map((cm) =>
            cm.column === column && cm.entity === entity
              ? { ...cm, currentPattern: pattern }
              : cm,
          ),
        };
      }
      return {
        columnMaskings: [
          ...s.columnMaskings,
          { column, entity, currentPattern: pattern },
        ],
      };
    }),

  addRlsRule: (rule) =>
    set((s) => ({
      rlsRules: [
        ...s.rlsRules,
        { ...rule, id: `rls-${Date.now()}` },
      ],
    })),

  removeRlsRule: (id) =>
    set((s) => ({
      rlsRules: s.rlsRules.filter((r) => r.id !== id),
    })),

  updateRlsRule: (id, updates) =>
    set((s) => ({
      rlsRules: s.rlsRules.map((r) =>
        r.id === id ? { ...r, ...updates } : r,
      ),
    })),

  // Deployment validation
  getStepValidation: () => {
    const s = useSemanticArchitectStore.getState();
    const pending: string[] = [];
    const selectedTables = s.tables.filter((t) => t.selected);
    if (selectedTables.length === 0) pending.push("Step 1 Tables: Select at least one table");
    if (s.mappedEntities.length === 0) pending.push("Step 2 Mapping: Add at least one mapped entity");
    if (s.relationships.length === 0) pending.push("Step 3 Relations: Define at least one relationship");
    if (s.rules.length === 0) pending.push("Step 4 Rules: Add at least one validation rule");
    if (s.metrics.length === 0) pending.push("Step 5 Metrics: Add at least one metric");
    if (s.rlsRules.length === 0) pending.push("Step 6 Security: Add at least one RLS rule");
    return { valid: pending.length === 0, pending };
  },
}));
