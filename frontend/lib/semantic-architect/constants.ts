/**
 * Semantic Architect — Centralized UI constants.
 * All option arrays, badge maps, icon maps, and editor tab definitions
 * used across wizard pages and components live here.
 */

import type {
  AggregationType,
  MetricDataType,
  GovernanceTagType,
  Cardinality,
  JoinType,
  RuleStatus,
  MaskingPattern,
  ModelStatus,
} from "@/lib/semantic-architect/types";

import type {
  GovernanceTag as WizardGovernanceTag,
  RuleStatus as WizardRuleStatus,
  AggregationType as WizardAggregationType,
  MetricDataType as WizardMetricDataType,
  Cardinality as WizardCardinality,
  JoinType as WizardJoinType,
} from "@/stores/semantic-model-store";

// ── Editor Tabs (shared across multiple components) ─────────────────────────

export const EDITOR_TABS = [
  { key: "visual" as const, label: "Visual Picker", icon: "tune" },
  { key: "sql" as const, label: "SQL Editor", icon: "code" },
  { key: "ai" as const, label: "AI Assistant", icon: "auto_awesome" },
] as const;

// ── Wizard Step Icons ───────────────────────────────────────────────────────

export const WIZARD_STEP_ICONS: Record<number, string> = {
  1: "table_chart",
  2: "schema",
  3: "share",
  4: "rule",
  5: "analytics",
  6: "security",
  7: "verified",
};

// ── Wizard Stepper Steps ────────────────────────────────────────────────────

export const STEPPER_STEPS = [
  { num: 1, label: "Entities", path: "tables" },
  { num: 2, label: "Attribute Definition", path: "mapping" },
  { num: 3, label: "Relations", path: "relations" },
  { num: 4, label: "Rules", path: "rules" },
  { num: 5, label: "Metrics", path: "metrics" },
  { num: 6, label: "Security", path: "security" },
  { num: 7, label: "Validation", path: "validation" },
] as const;

// ── Mapping Page Constants ──────────────────────────────────────────────────

export const DATA_TYPES = ["Currency (USD)", "Decimal", "Integer", "Percentage", "String", "Date"];
export const RETENTION_OPTIONS = ["Indefinite", "30 Days", "90 Days", "1 Year", "3 Years"];
export const ACCESS_LEVELS = ["Internal", "Public", "Restricted", "Confidential"];
export const MASKING_PATTERNS_UI = ["Full Mask", "Partial Mask", "Hash", "Redact", "None"];
export const MOCK_DATA_TYPES_UI = ["string", "integer", "email", "phone", "ssn"];

export const GOV_TAGS: WizardGovernanceTag[] = ["PII", "PHI", "Sensitive", "General"];

export const COLUMN_ICONS: Record<string, string> = {
  id: "key",
  _id: "key",
  date: "calendar_today",
  _date: "calendar_today",
  amount: "numbers",
  revenue: "numbers",
  price: "numbers",
  count: "numbers",
  name: "badge",
  email: "alternate_email",
};

export function getColumnIcon(col: string): string {
  for (const [key, icon] of Object.entries(COLUMN_ICONS)) {
    if (col.toLowerCase().includes(key)) return icon;
  }
  return "tag";
}

// ── Mapping Step (architect store) Constants ────────────────────────────────

export const GOVERNANCE_TAGS: GovernanceTagType[] = ["PII", "PHI", "Confidential", "Public", "Internal"];
export const MASKING_OPTIONS: MaskingPattern[] = ["none", "full", "partial", "hash", "redact"];

export const DATA_TYPE_BADGE: Record<string, string> = {
  currency: "bg-tertiary/20 text-tertiary",
  string: "bg-surface-container-high text-on-surface-variant",
  integer: "bg-primary/10 text-primary",
  decimal: "bg-primary/10 text-primary",
  boolean: "bg-error/10 text-error",
  timestamp: "bg-surface-container-high text-on-surface-variant",
};

// ── Relations Page Constants ────────────────────────────────────────────────

export const CARDINALITIES: WizardCardinality[] = ["1:1", "1:N", "N:1", "N:M"];

export const JOIN_TYPES_OPTIONS: { value: WizardJoinType; label: string; icon: string }[] = [
  { value: "inner", label: "Inner Join", icon: "join_inner" },
  { value: "left", label: "Left Join", icon: "join_left" },
  { value: "right", label: "Right Join", icon: "join_right" },
];

export const CARDINALITY_OPTIONS: Cardinality[] = ["1:1", "1:N", "N:1", "N:M"];

// ── Rules Page Constants ────────────────────────────────────────────────────

export const RULE_STATUS_BADGE: Record<WizardRuleStatus, string> = {
  active: "bg-primary/10 text-primary",
  failing: "bg-error/10 text-error",
  disabled: "bg-surface-container-high text-on-surface-variant",
};

export const MOCK_OPERATORS = ["equals", "not equals", "greater than", "less than", "is null", "is not null", "contains"];
export const ACTION_TYPES = ["Reject Record", "Flag for Review", "Set Default Value", "Log Warning"];

// ── Metrics Page Constants ──────────────────────────────────────────────────

export const AGGREGATIONS: WizardAggregationType[] = ["SUM", "COUNT", "AVG", "MIN", "MAX"];
export const METRIC_DATA_TYPES: WizardMetricDataType[] = ["decimal", "integer", "currency", "percentage"];

export const AGGREGATION_OPTIONS: AggregationType[] = ["SUM", "COUNT", "AVG", "MIN", "MAX", "MEDIAN"];
export const DATA_TYPE_OPTIONS: MetricDataType[] = ["currency", "integer", "decimal", "percentage"];

// ── Security Page Constants ─────────────────────────────────────────────────

export const MOCK_ROLES = ["Admin", "Analyst", "Viewer", "Data Engineer", "Manager"];

// ── Validation Page Constants ───────────────────────────────────────────────

export const VALIDATION_STATUS_STYLE: Record<string, string> = {
  Active: "bg-surface-container-high border border-outline-variant/50 text-on-surface",
  "At Risk": "bg-tertiary-fixed text-tertiary border border-tertiary-fixed-dim",
  Pending: "bg-surface-container-highest border border-outline-variant text-outline",
};

// ── Listing Page Constants ──────────────────────────────────────────────────

export const STATUS_COLOR_MAP: Record<string, string> = {
  active: "bg-tertiary text-on-primary",
  draft: "bg-surface-container-high text-on-surface",
  deprecated: "bg-error text-on-primary",
};

export const STATUS_OPTIONS = [
  { label: "Active", value: "active" },
  { label: "Draft", value: "draft" },
  { label: "Deprecated", value: "deprecated" },
];

export const SORT_OPTIONS = [
  { label: "Name", value: "name" },
  { label: "Version", value: "version" },
  { label: "Entities", value: "entities" },
];

// ── Builder Page Constants ──────────────────────────────────────────────────

export const BUTTON_BASE =
  "px-4 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest";

// ── Line Numbers Helper ─────────────────────────────────────────────────────

export const LINE_NUMBERS = Array.from({ length: 20 }, (_, i) => i + 1);
