/**
 * Semantic Model Store — Type definitions.
 * All per-model data types used by the semantic-model-store.
 */

import type { DataModel } from "@/lib/semantic-architect/types";
import type { PaginationMeta } from "@/lib/api/types";

// ── Per-model data types ────────────────────────────────────────────────────

export interface SemanticTableColumn {
  name: string;
  data_type: string;
  is_primary_key: boolean;
}

export interface SemanticTable {
  id: string;
  name: string;
  schema: string;
  connectionName: string;
  columnCount: number;
  rows: string;
  /** Column names for UI display */
  columns: string[];
  /** Full column metadata including data_type — used when serializing to the backend */
  columnData?: SemanticTableColumn[];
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
  enabled: boolean;
}

// ── Wizard introspection types ──────────────────────────────────────────────

export interface WizardColumnMeta {
  column_name: string;
  data_type: string;
  is_primary_key: boolean;
}

export interface WizardTableMeta {
  id: string; // "${schema}.${table_name}"
  table_name: string;
  table_type: string;
  schema: string;
  columns: WizardColumnMeta[];
}

// ── Store Interface ─────────────────────────────────────────────────────────

export interface SemanticModelState {
  data: DataModel[];
  selectedItem: DataModel | null;
  loading: boolean;
  error: string | null;
  meta: PaginationMeta | null;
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
  wizardStepSaving: boolean;
  wizardStepSaveError: string | null;
  wizardDeployError: string | null;
  // Wizard introspection state
  wizardSchemas: string[];
  wizardSchemaTables: Record<string, WizardTableMeta[]>;
  wizardSelectedSchema: string | null;
  wizardFetchingSchemas: boolean;
  wizardFetchError: string | null;
}

export interface SemanticModelActions {
  fetch: (params?: Record<string, unknown>) => Promise<void>;
  create: (item: Partial<DataModel>) => Promise<void>;
  update: (id: string, item: Partial<DataModel>) => Promise<void>;
  remove: (id: string) => Promise<void>;
  setSelected: (item: DataModel | null) => void;
  reset: () => void;
  // Sub-resource save actions
  saveTables: (modelId: string) => Promise<void>;
  saveMappings: (modelId: string) => Promise<void>;
  saveRelations: (modelId: string) => Promise<void>;
  saveMetrics: (modelId: string) => Promise<void>;
  saveRules: (modelId: string) => Promise<void>;
  saveSecurity: (modelId: string) => Promise<void>;
  // Tables
  addTablesToModel: (modelId: string, tables: SemanticTable[]) => void;
  setModelTables: (modelId: string, tables: SemanticTable[]) => void;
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
  ensureWizardModel: () => Promise<void>;
  saveCurrentStep: (step: number) => Promise<void>;
  startWizard: () => void;
  loadWizardForEdit: (model: DataModel) => void;
  loadModelForEdit: (modelId: string) => Promise<void>;
  resetWizard: () => void;
  setWizardModelName: (name: string) => void;
  setWizardConnection: (id: string | null) => void;
  toggleWizardTable: (id: string) => void;
  setWizardStep: (step: number) => void;
  saveWizard: () => void;
  deployWizard: (versionLabel: string, mode?: "new" | "edit") => Promise<{ success: boolean; failedStep?: number }>;
  fetchWizardSchemas: (connectionId: string) => Promise<void>;
  setWizardSelectedSchema: (schema: string | null) => void;
}

export type SemanticModelStore = SemanticModelState & SemanticModelActions;
