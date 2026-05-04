// ── Model Status ──
export type ModelStatus = "active" | "draft" | "deprecated";

// ── Dashboard Types ──
export interface DataModel {
  id: string;
  name: string;
  version: string;
  status: ModelStatus;
  team: string;
  lastActivity: string;
  entityCount: number;
  description: string;
  action: string;
}

export interface ActivityEntry {
  id: string;
  timestamp: string;
  user: string;
  action: string;
  model: string;
  detail: string;
}

// ── Step 1: Tables ──
export interface DataSourceConnection {
  id: string;
  name: string;
  isActive: boolean;
}

export interface SchemaColumn {
  name: string;
  type: string;
}

export interface SchemaTable {
  id: string;
  name: string;
  connectionId: string;
  columnCount: number;
  rowCount: string;
  selected: boolean;
  columns: SchemaColumn[];
}

// ── Step 2: Mapping ──
export interface RawSchemaTable {
  name: string;
  columns: SchemaColumn[];
}

export type GovernanceTagType = "PII" | "PHI" | "Confidential" | "Public" | "Internal";

export type EntityType = "dimension" | "measure";

export interface MappedEntity {
  id: string;
  businessName: string;
  dataType: string;
  entityType: EntityType;
  sqlExpression: string;
  governanceTags: GovernanceTagType[];
  retentionPolicy: string;
  accessLevel: string;
  sourceColumns: { table: string; column: string }[];
  enabled: boolean;
}

// ── Step 3: Relations ──
export type Cardinality = "1:1" | "1:N" | "N:1" | "N:M";
export type JoinType = "left" | "inner" | "right";

export interface Relationship {
  id: string;
  sourceEntity: string;
  targetEntity: string;
  cardinality: Cardinality;
  primaryKey: string;
  foreignKey: string;
  joinType: JoinType;
  alias: string;
}

// ── Step 4: Rules ──
export type RuleStatus = "active" | "failing" | "disabled";

export interface ValidationRule {
  id: string;
  name: string;
  status: RuleStatus;
  targetEntity: string;
  condition: string;
  action: string;
  sqlExpression: string;
}

// ── Step 5: Metrics ──
export type AggregationType = "SUM" | "COUNT" | "AVG" | "MIN" | "MAX" | "MEDIAN";
export type MetricDataType = "currency" | "integer" | "decimal" | "percentage";

export interface MetricPreviewRow {
  [key: string]: string | number;
}

export interface Metric {
  id: string;
  name: string;
  entity: string;
  aggregation: AggregationType;
  dataType: MetricDataType;
  expression: string;
  previewData: MetricPreviewRow[];
}

// ── Step 6: Security ──
export interface RlsRule {
  id: string;
  name: string;
  entity: string;
  condition: string;
  role: string;
}

export interface RoleAssignment {
  role: string;
  entities: { name: string; enabled: boolean }[];
}

export type MaskingPattern = "none" | "full" | "partial" | "hash" | "redact";

export interface ColumnMasking {
  column: string;
  entity: string;
  currentPattern: MaskingPattern;
}

// ── Wizard State ──
export type WizardStep = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const WIZARD_STEPS = [
  { step: 1 as const, label: "Entities", number: "01" },
  { step: 2 as const, label: "Attribute Definition", number: "02" },
  { step: 3 as const, label: "Relations", number: "03" },
  { step: 4 as const, label: "Rules", number: "04" },
  { step: 5 as const, label: "Metrics", number: "05" },
  { step: 6 as const, label: "Security", number: "06" },
  { step: 7 as const, label: "Validation", number: "07" },
] as const;
