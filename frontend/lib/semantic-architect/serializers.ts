/**
 * Serializers — Pure functions that transform frontend Zustand types to backend
 * payload shapes for each wizard step PUT endpoint.
 *
 * Every field collected in the UI is serialized here so nothing is silently dropped.
 */

import type {
  SemanticTable,
  MappedEntity,
  Relation,
  ValidationRule,
  Metric,
  RlsRule,
  ColumnMasking,
  SemanticTableColumn,
} from "@/stores/semantic-model-store.types";

// ── Backend payload interfaces ────────────────────────────────────────────────

export interface SerializedColumn {
  name: string;
  data_type: string;
  is_primary_key: boolean;
  nullable?: boolean;
}

export interface SerializedTable {
  name: string;
  schema_name: string;
  connection_id: string | null;
  connection_name: string;
  columns: SerializedColumn[];
}

export interface SerializedMapping {
  source: string;
  target: string;
  transform: string;
  entity_type: string;
  data_type: string;
  governance_tags: string[];
  retention_policy: string;
  access_level: string;
  description: string;
}

export interface SerializedRelation {
  name: string;
  source_entity: string;
  target_entity: string;
  primary_key: string;
  foreign_key: string;
  cardinality: string;
  join_type: string;
  join_condition: string;
}

export interface SerializedRule {
  name: string;
  description: string;
  target_entity: string;
  condition: string;
  action: string;
  expression: string;
  severity: string;
}

export interface SerializedMetric {
  name: string;
  entity: string;
  aggregation: string;
  data_type: string;
  expression: string;
  description: string;
}

export interface SerializedRlsRule {
  name: string;
  entity: string;
  condition: string;
  roles: string[];
  enabled: boolean;
}

export interface SerializedColumnMasking {
  column: string;
  entity: string;
  data_type: string;
  pattern: string;
  exempt_roles: string[];
  enabled: boolean;
}

export interface SerializedSecurity {
  rls_rules: SerializedRlsRule[];
  column_masking: SerializedColumnMasking[];
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function splitRoles(raw: string): string[] {
  return raw
    ? raw.split(",").map((s) => s.trim()).filter(Boolean)
    : [];
}

// ── Step 1: Tables ────────────────────────────────────────────────────────────

/**
 * Serialize selected tables for PUT /semantic-models/{id}/tables.
 * Includes connection provenance and full column metadata (name, data_type,
 * is_primary_key) so the backend stores a complete picture of each entity.
 */
export function serializeTables(
  tables: SemanticTable[],
  connectionId?: string | null,
): SerializedTable[] {
  return tables.map((t) => ({
    name: t.name,
    schema_name: t.schema,
    connection_id: connectionId ?? null,
    connection_name: t.connectionName,
    columns: t.columnData
      ? t.columnData.map((c) => ({
          name: c.name,
          data_type: c.data_type,
          is_primary_key: c.is_primary_key,
        }))
      : t.columns.map((name) => ({
          name,
          data_type: "text",
          is_primary_key: false,
        })),
  }));
}

// ── Step 2: Attribute Definitions (Mappings) ──────────────────────────────────

/**
 * Serialize attribute definitions for PUT /semantic-models/{id}/mappings.
 * Stores every field the user sets: business name, entity type, data type,
 * SQL transform, governance tags, retention policy, and access level.
 */
export function serializeMappings(mappings: MappedEntity[]): SerializedMapping[] {
  return mappings.map((m) => ({
    source: m.sourceColumn,
    target: m.businessName,
    transform: m.sqlExpression,
    entity_type: m.entityType,
    data_type: m.dataType,
    governance_tags: m.governanceTags ?? [],
    retention_policy: m.retentionPolicy ?? "",
    access_level: m.accessLevel ?? "",
    description: m.sqlExpression
      ? `${m.entityType} · ${m.dataType} — ${m.sqlExpression}`
      : `${m.entityType} · ${m.dataType}`,
  }));
}

// ── Step 3: Relations ─────────────────────────────────────────────────────────

/**
 * Serialize entity relations for PUT /semantic-models/{id}/relations.
 * Stores source/target entities, join keys, cardinality, and join type so the
 * backend has a full description of every relationship.
 */
export function serializeRelations(relations: Relation[]): SerializedRelation[] {
  return relations.map((r) => ({
    name: `${r.sourceEntity}_${r.targetEntity}`,
    source_entity: r.sourceEntity,
    target_entity: r.targetEntity,
    primary_key: r.primaryKey,
    foreign_key: r.foreignKey,
    cardinality: r.cardinality,
    join_type: r.joinType,
    join_condition: `${r.primaryKey} = ${r.foreignKey}`,
  }));
}

// ── Step 4: Validation Rules ──────────────────────────────────────────────────

/**
 * Serialize validation rules for PUT /semantic-models/{id}/rules.
 * Stores target entity, both visual-mode (condition/action) and SQL-mode
 * (expression) representations, severity, and description.
 */
export function serializeRules(rules: ValidationRule[]): SerializedRule[] {
  return rules.map((r) => ({
    name: r.name,
    description: r.description,
    target_entity: r.targetEntity,
    condition: r.condition,
    action: r.action,
    expression: r.sqlExpression || r.condition,
    severity: r.status,
  }));
}

// ── Step 5: Metrics ───────────────────────────────────────────────────────────

/**
 * Serialize metrics for PUT /semantic-models/{id}/metrics.
 * Stores entity, aggregation function, data type, SQL expression, and a
 * human-readable description.
 */
export function serializeMetrics(metrics: Metric[]): SerializedMetric[] {
  return metrics.map((m) => ({
    name: m.name,
    entity: m.entity,
    aggregation: m.aggregation,
    data_type: m.dataType,
    expression: m.expression,
    description: `${m.aggregation}(${m.expression}) · ${m.dataType}`,
  }));
}

// ── Step 6: Security (RLS + Column Masking) ───────────────────────────────────

/**
 * Serialize security config for PUT /semantic-models/{id}/security.
 * Stores RLS rules (name, entity, SQL condition, roles) and column masking
 * rules (column, entity, masking pattern, exempt roles).
 */
export function serializeSecurity(
  rlsRules: RlsRule[],
  columnMasking: ColumnMasking[],
): SerializedSecurity {
  return {
    rls_rules: rlsRules.map((r) => ({
      name: r.name,
      entity: r.entity,
      condition: r.condition,
      roles: splitRoles(r.roles),
      enabled: true,
    })),
    column_masking: columnMasking.map((m) => ({
      column: m.column,
      entity: m.entity,
      data_type: m.dataType ?? "",
      pattern: m.pattern,
      exempt_roles: splitRoles(m.exemptRoles),
      enabled: m.enabled ?? true,
    })),
  };
}
