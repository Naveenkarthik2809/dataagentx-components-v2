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
  RawSchemaTable,
  MappedEntity,
  GovernanceTagType,
  Relationship,
  JoinType,
  ValidationRule,
  Metric,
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
  rawSchemaTables,
  mappedEntities,
  relationships,
  rules,
  metrics,
  rlsRules,
  roleAssignments,
  columnMaskings,
} from "@/lib/semantic-architect/mock-data";

// ── Store Interface ─────────────────────────────────────────────────────────

interface SemanticArchitectState {
  // Dashboard
  featuredModel: DataModel;
  models: DataModel[];
  activityFeed: ActivityEntry[];

  // Wizard navigation
  currentStep: WizardStep;

  // Step 1: Tables
  connections: DataSourceConnection[];
  activeConnectionId: string;
  tables: SchemaTable[];

  // Step 2: Mapping
  rawSchemaTables: RawSchemaTable[];
  schemaSearchQuery: string;
  mappedEntities: MappedEntity[];
  mappingActiveTab: "calculation" | "properties" | "governance";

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
  // Wizard navigation
  setStep: (step: WizardStep) => void;
  nextStep: () => void;
  prevStep: () => void;

  // Step 1
  setActiveConnection: (id: string) => void;
  toggleTableSelection: (id: string) => void;

  // Step 2
  setSchemaSearchQuery: (query: string) => void;
  setMappingActiveTab: (tab: "calculation" | "properties" | "governance") => void;
  toggleGovernanceTag: (entityId: string, tag: GovernanceTagType) => void;

  // Step 3
  selectRelationship: (id: string | null) => void;
  updateRelationshipJoinType: (id: string, joinType: JoinType) => void;

  // Step 4
  selectRule: (id: string | null) => void;
  setRuleActiveTab: (tab: "visual" | "sql" | "ai") => void;
  updateRuleSqlExpression: (id: string, sql: string) => void;

  // Step 5
  selectMetric: (id: string | null) => void;
  setMetricFilterQuery: (query: string) => void;
  toggleMetricPreview: () => void;

  // Step 6
  toggleRoleEntityAccess: (role: string, entity: string) => void;
  updateColumnMasking: (column: string, pattern: MaskingPattern) => void;
}

type SemanticArchitectStore = SemanticArchitectState & SemanticArchitectActions;

// ── Store ───────────────────────────────────────────────────────────────────

export const useSemanticArchitectStore = create<SemanticArchitectStore>((set) => ({
  // ── Initial State ───────────────────────────────────────────────────────

  // Dashboard
  featuredModel,
  models,
  activityFeed,

  // Wizard navigation
  currentStep: 1,

  // Step 1: Tables
  connections,
  activeConnectionId: "conn-001",
  tables,

  // Step 2: Mapping
  rawSchemaTables,
  schemaSearchQuery: "",
  mappedEntities,
  mappingActiveTab: "calculation",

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

  // Wizard navigation
  setStep: (step) =>
    set({ currentStep: Math.max(1, Math.min(6, step)) as WizardStep }),

  nextStep: () =>
    set((s) => ({
      currentStep: Math.min(s.currentStep + 1, 6) as WizardStep,
    })),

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

  // Step 2
  setSchemaSearchQuery: (query) => set({ schemaSearchQuery: query }),

  setMappingActiveTab: (tab) => set({ mappingActiveTab: tab }),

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

  // Step 3
  selectRelationship: (id) => set({ selectedRelationshipId: id }),

  updateRelationshipJoinType: (id, joinType) =>
    set((s) => ({
      relationships: s.relationships.map((r) =>
        r.id === id ? { ...r, joinType } : r,
      ),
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

  // Step 5
  selectMetric: (id) => set({ selectedMetricId: id }),

  setMetricFilterQuery: (query) => set({ metricFilterQuery: query }),

  toggleMetricPreview: () =>
    set((s) => ({ metricPreviewExpanded: !s.metricPreviewExpanded })),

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

  updateColumnMasking: (column, pattern) =>
    set((s) => ({
      columnMaskings: s.columnMaskings.map((cm) =>
        cm.column === column ? { ...cm, currentPattern: pattern } : cm,
      ),
    })),
}));
