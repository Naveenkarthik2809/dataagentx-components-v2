/**
 * Semantic Model Wizard — Per-step validation functions.
 *
 * Pure functions that validate wizard step data against the constraints
 * defined in the requirements (3.3, 3.4, 4.2, 4.8, 5.2, 6.2, 6.8, 7.2, 7.3, 8.1, 8.2, 8.4).
 */

import type {
  MappedEntity,
  Relation,
  ValidationRule,
  Metric,
  RlsRule,
  SemanticTable,
  ColumnMasking,
} from "@/stores/semantic-model-store.types";

// ── Result type ─────────────────────────────────────────────────────────────

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

// ── Step 2: Mapping validation ──────────────────────────────────────────────

/**
 * Validates a MappedEntity for Step 2 (Attribute Definition).
 *
 * Checks:
 * - businessName: non-empty, 1-128 chars
 * - dataType: non-empty
 * - sqlExpression: non-empty, 1-1024 chars
 * - entityType: must be "dimension" or "measure"
 * - governanceTags: at least one tag
 * - retentionPolicy: non-empty
 * - accessLevel: non-empty
 *
 * Validates: Requirements 3.3, 3.4
 */
export function validateMapping(entity: MappedEntity): ValidationResult {
  const errors: Record<string, string> = {};

  // businessName: non-empty, max 128 chars
  if (!entity.businessName || entity.businessName.trim().length === 0) {
    errors.businessName = "Business name is required";
  } else if (entity.businessName.length > 128) {
    errors.businessName = "Business name must be at most 128 characters";
  }

  // dataType: non-empty
  if (!entity.dataType || entity.dataType.trim().length === 0) {
    errors.dataType = "Data type is required";
  }

  // sqlExpression: non-empty, max 1024 chars
  if (!entity.sqlExpression || entity.sqlExpression.trim().length === 0) {
    errors.sqlExpression = "SQL expression is required";
  } else if (entity.sqlExpression.length > 1024) {
    errors.sqlExpression = "SQL expression must be at most 1024 characters";
  }

  // entityType: must be "dimension" or "measure"
  if (entity.entityType !== "dimension" && entity.entityType !== "measure") {
    errors.entityType = 'Entity type must be "dimension" or "measure"';
  }

  // governanceTags: at least one
  if (!entity.governanceTags || entity.governanceTags.length === 0) {
    errors.governanceTags = "At least one governance tag is required";
  }

  // retentionPolicy: non-empty
  if (!entity.retentionPolicy || entity.retentionPolicy.trim().length === 0) {
    errors.retentionPolicy = "Retention policy is required";
  }

  // accessLevel: non-empty
  if (!entity.accessLevel || entity.accessLevel.trim().length === 0) {
    errors.accessLevel = "Access level is required";
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

// ── Step 4: Validation Rule validation ──────────────────────────────────────

/**
 * Validates a ValidationRule for Step 4 (Rule Builder).
 *
 * Checks:
 * - name: non-empty, 1-100 chars
 * - targetEntity: non-empty
 * - condition OR sqlExpression: non-empty, 1-5000 chars
 * - action: non-empty
 *
 * Validates: Requirements 5.2
 */
export function validateRule(rule: ValidationRule): ValidationResult {
  const errors: Record<string, string> = {};

  // name: non-empty, max 100 chars
  if (!rule.name || rule.name.trim().length === 0) {
    errors.name = "Rule name is required";
  } else if (rule.name.length > 100) {
    errors.name = "Rule name must be at most 100 characters";
  }

  // targetEntity: non-empty
  if (!rule.targetEntity || rule.targetEntity.trim().length === 0) {
    errors.targetEntity = "Target entity is required";
  }

  // condition or sqlExpression: at least one must be non-empty, max 5000 chars
  const hasCondition = rule.condition && rule.condition.trim().length > 0;
  const hasSqlExpression =
    rule.sqlExpression && rule.sqlExpression.trim().length > 0;

  if (!hasCondition && !hasSqlExpression) {
    errors.condition = "A condition or SQL expression is required";
  } else {
    if (hasCondition && rule.condition.length > 5000) {
      errors.condition = "Condition must be at most 5000 characters";
    }
    if (hasSqlExpression && rule.sqlExpression.length > 5000) {
      errors.sqlExpression = "SQL expression must be at most 5000 characters";
    }
  }

  // action: non-empty
  if (!rule.action || rule.action.trim().length === 0) {
    errors.action = "Action is required";
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

// ── Step 5: Metric validation ───────────────────────────────────────────────

/**
 * Validates a Metric for Step 5 (Metric Editor).
 *
 * Checks:
 * - name: non-empty, 1-100 chars, unique among existingNames
 * - entity: non-empty
 * - expression: non-empty, 1-5000 chars
 *
 * Validates: Requirements 6.2, 6.8
 */
export function validateMetric(
  metric: Metric,
  existingNames: string[]
): ValidationResult {
  const errors: Record<string, string> = {};

  // name: non-empty, max 100 chars
  if (!metric.name || metric.name.trim().length === 0) {
    errors.name = "Metric name is required";
  } else if (metric.name.length > 100) {
    errors.name = "Metric name must be at most 100 characters";
  } else if (existingNames.includes(metric.name)) {
    errors.name = "Metric name must be unique";
  }

  // entity: non-empty
  if (!metric.entity || metric.entity.trim().length === 0) {
    errors.entity = "Entity is required";
  }

  // expression: required only when entity+aggregation aren't set (visual mode auto-fills it)
  const hasExpression = metric.expression && metric.expression.trim().length > 0;
  const canAutoGenerate = metric.entity && metric.entity.trim().length > 0 && metric.aggregation;
  if (!hasExpression && !canAutoGenerate) {
    errors.expression = "Expression is required (or select an entity and aggregation)";
  } else if (hasExpression && metric.expression.length > 5000) {
    errors.expression = "Expression must be at most 5000 characters";
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

// ── Step 6: RLS Rule validation ─────────────────────────────────────────────

/**
 * Validates an RLS Rule for Step 6 (Security Manager).
 *
 * Checks:
 * - name: non-empty, 1-100 chars, unique among existingNames
 * - entity: non-empty
 * - condition: non-empty, 1-500 chars
 * - roles: non-empty
 *
 * Validates: Requirements 7.2, 7.3
 */
export function validateRlsRule(
  rule: RlsRule,
  existingNames: string[]
): ValidationResult {
  const errors: Record<string, string> = {};

  // name: non-empty, max 100 chars, unique
  if (!rule.name || rule.name.trim().length === 0) {
    errors.name = "Rule name is required";
  } else if (rule.name.length > 100) {
    errors.name = "Rule name must be at most 100 characters";
  } else if (existingNames.includes(rule.name)) {
    errors.name = "Rule name must be unique";
  }

  // entity: non-empty
  if (!rule.entity || rule.entity.trim().length === 0) {
    errors.entity = "Entity is required";
  }

  // condition: non-empty, max 500 chars
  if (!rule.condition || rule.condition.trim().length === 0) {
    errors.condition = "Condition is required";
  } else if (rule.condition.length > 500) {
    errors.condition = "Condition must be at most 500 characters";
  }

  // roles: non-empty
  if (!rule.roles || rule.roles.trim().length === 0) {
    errors.roles = "At least one role is required";
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

// ── Step 3: Relation validation ─────────────────────────────────────────────

/**
 * Validates a Relation for Step 3 (Relation Configurator).
 *
 * Checks:
 * - All fields non-empty (sourceEntity, targetEntity, primaryKey, foreignKey, cardinality, joinType)
 * - No duplicate (sourceEntity, targetEntity, primaryKey, foreignKey) combination in existingRelations
 *
 * Validates: Requirements 4.2, 4.8
 */
export function validateRelation(
  relation: Relation,
  existingRelations: Relation[]
): ValidationResult {
  const errors: Record<string, string> = {};

  // sourceEntity: non-empty
  if (!relation.sourceEntity || relation.sourceEntity.trim().length === 0) {
    errors.sourceEntity = "Source entity is required";
  }

  // targetEntity: non-empty
  if (!relation.targetEntity || relation.targetEntity.trim().length === 0) {
    errors.targetEntity = "Target entity is required";
  }

  // primaryKey: non-empty
  if (!relation.primaryKey || relation.primaryKey.trim().length === 0) {
    errors.primaryKey = "Primary key is required";
  }

  // foreignKey: non-empty
  if (!relation.foreignKey || relation.foreignKey.trim().length === 0) {
    errors.foreignKey = "Foreign key is required";
  }

  // cardinality: non-empty
  if (!relation.cardinality || relation.cardinality.trim().length === 0) {
    errors.cardinality = "Cardinality is required";
  }

  // joinType: non-empty
  if (!relation.joinType || relation.joinType.trim().length === 0) {
    errors.joinType = "Join type is required";
  }

  // Duplicate check: (sourceEntity, targetEntity, primaryKey, foreignKey)
  const isDuplicate = existingRelations.some(
    (existing) =>
      existing.id !== relation.id &&
      existing.sourceEntity === relation.sourceEntity &&
      existing.targetEntity === relation.targetEntity &&
      existing.primaryKey === relation.primaryKey &&
      existing.foreignKey === relation.foreignKey
  );

  if (isDuplicate) {
    errors.duplicate =
      "A relationship with this source, target, primary key, and foreign key combination already exists";
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

// ── Step 7: Version label validation ────────────────────────────────────────

/**
 * Validates a version label for deployment.
 *
 * Returns true if the label is non-empty, not whitespace-only, and at most 50 chars.
 *
 * Validates: Requirements 8.4
 */
export function validateVersionLabel(label: string): boolean {
  if (!label || label.trim().length === 0) {
    return false;
  }
  if (label.length > 50) {
    return false;
  }
  return true;
}

// ── Step 7: Validation summary ──────────────────────────────────────────────

export interface ValidationSummary {
  counts: Record<string, number>;
  pendingSteps: { step: number; name: string }[];
}

interface ModelStateForSummary {
  tables: SemanticTable[];
  mappings: MappedEntity[];
  relations: Relation[];
  rules: ValidationRule[];
  metrics: Metric[];
  rlsRules: RlsRule[];
  masking: ColumnMasking[];
}

const STEP_DEFINITIONS: { step: number; name: string; getCount: (state: ModelStateForSummary) => number }[] = [
  { step: 1, name: "Entities", getCount: (s) => s.tables.length },
  { step: 2, name: "Attribute Definition", getCount: (s) => s.mappings.length },
  { step: 3, name: "Relations", getCount: (s) => s.relations.length },
  { step: 4, name: "Rules", getCount: (s) => s.rules.length },
  { step: 5, name: "Metrics", getCount: (s) => s.metrics.length },
  { step: 6, name: "Security", getCount: (s) => s.rlsRules.length + s.masking.length },
];

/**
 * Returns a validation summary with counts per step and a list of pending steps.
 *
 * A step is "pending" if its collection has zero items.
 *
 * Validates: Requirements 8.1, 8.2
 */
export function getValidationSummary(
  modelState: ModelStateForSummary
): ValidationSummary {
  const counts: Record<string, number> = {};
  const pendingSteps: { step: number; name: string }[] = [];

  for (const { step, name, getCount } of STEP_DEFINITIONS) {
    const count = getCount(modelState);
    counts[name] = count;
    if (count === 0) {
      pendingSteps.push({ step, name });
    }
  }

  return { counts, pendingSteps };
}
