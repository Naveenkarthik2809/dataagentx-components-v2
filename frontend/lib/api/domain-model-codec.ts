/**
 * Codec utilities for domain models.
 *
 * - `normalizeDomainModel`  — converts backend snake_case API response → frontend camelCase DomainModel
 * - `buildEntitiesPayload`  — converts wizard Step 1 table selection → backend entities[]
 * - `buildEventsPayload`    — converts wizard Step 2 events/actions → backend events[]
 */

import { mockId } from "@/lib/mock/generators/helpers";
import type {
  DomainModel,
  Entity,
  SourceTable,
  DomainEvent,
  DataSelectionRow,
  ConditionGroup,
  Condition,
  EventAction,
  DomainRule,
  DatabaseType,
  ActionType,
  ConditionOperator,
  EventClassification,
  IndustryCategory,
} from "@/lib/mock/generators/domain-models";
import type { CreationEvent, ActionStep } from "@/stores/model-creation-store";

// ── Raw backend shapes ────────────────────────────────────────────────────────

export interface BackendSourceTable {
  name: string;
  database_type?: string | null;
  column_count?: number | null;
  linked_semantic_model_id?: string | null;
}

export interface BackendEntity {
  name: string;
  description?: string | null;
  source_tables?: BackendSourceTable[];
}

export interface BackendCondition {
  entity?: string | null;
  field: string;
  operator: string;
  value?: string | null;
}

export interface BackendTriggerLogic {
  logical_operator?: string;
  conditions?: BackendCondition[];
}

export interface BackendDataSelection {
  source_entity?: string | null;
  attribute?: string | null;
  alias?: string | null;
}

export interface BackendAction {
  type: string;
  label?: string | null;
  config?: Record<string, unknown>;
  order?: number | null;
}

export interface BackendEvent {
  name: string;
  classification?: string | null;
  description?: string | null;
  version?: string | null;
  data_selection?: BackendDataSelection[];
  trigger_logic?: BackendTriggerLogic | null;
  actions?: BackendAction[];
}

export interface BackendRuleDependency {
  name: string;
  type?: string | null;
}

export interface BackendConditionGroup {
  logical_operator?: string;
  conditions?: BackendCondition[];
}

export interface BackendRule {
  name: string;
  description?: string | null;
  version?: string | null;
  failure_message?: string | null;
  priority?: number | null;
  timeout_seconds?: number | null;
  condition_group?: BackendConditionGroup | null;
  dependencies?: BackendRuleDependency[];
}

export interface BackendDomainModel {
  id: string;
  workspace_id: string;
  name: string;
  description?: string | null;
  industry: string;
  version: number;
  status?: string | null;
  icon?: string | null;
  tags?: string[] | null;
  entities?: BackendEntity[];
  events?: BackendEvent[];
  rules?: BackendRule[];
  created_at: string;
  updated_at: string;
}

// ── Normalize: Backend → Frontend ─────────────────────────────────────────────

function normalizeSourceTable(t: BackendSourceTable): SourceTable {
  return {
    id: mockId("st"),
    name: t.name,
    databaseType: (t.database_type ?? "PostgreSQL") as DatabaseType,
    columnCount: t.column_count ?? 0,
    linkedSemanticModelId: t.linked_semantic_model_id ?? null,
  };
}

function normalizeEntity(e: BackendEntity): Entity {
  return {
    id: mockId("ent"),
    name: e.name,
    description: e.description ?? "",
    sourceTables: (e.source_tables ?? []).map(normalizeSourceTable),
  };
}

function normalizeCondition(c: BackendCondition): Condition & { entity?: string } {
  return {
    id: mockId("cond"),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    entity: (c as any).entity ?? "",
    field: c.field,
    operator: (c.operator ?? "equals") as ConditionOperator,
    value: c.value ?? "",
  };
}

function normalizeConditionGroup(tl?: BackendTriggerLogic | null): ConditionGroup {
  return {
    id: mockId("cg"),
    logicalOperator: ((tl?.logical_operator ?? "AND") as "AND" | "OR"),
    conditions: (tl?.conditions ?? []).map(normalizeCondition),
  };
}

function normalizeDataSelection(ds?: BackendDataSelection[]): DataSelectionRow[] {
  return (ds ?? []).map((d) => ({
    id: mockId("ds"),
    sourceEntity: d.source_entity ?? "",
    attribute: d.attribute ?? "",
    alias: d.alias ?? "",
  }));
}

function normalizeAction(a: BackendAction): EventAction {
  return {
    id: mockId("act"),
    type: (a.type ?? "apply_rule") as ActionType,
    label: a.label ?? a.type,
    config: a.config ?? {},
    order: a.order ?? 0,
  };
}

function normalizeEvent(e: BackendEvent): DomainEvent {
  return {
    id: mockId("evt"),
    name: e.name,
    classification: (e.classification ?? "business") as EventClassification,
    description: e.description ?? "",
    version: e.version ?? "1.0",
    dataSelection: normalizeDataSelection(e.data_selection),
    triggerLogic: normalizeConditionGroup(e.trigger_logic),
    actions: (e.actions ?? []).map(normalizeAction),
  };
}

function normalizeRule(r: BackendRule): DomainRule {
  return {
    id: mockId("rule"),
    name: r.name,
    description: r.description ?? "",
    version: r.version ?? "1.0",
    conditionGroup: {
      id: mockId("cg"),
      logicalOperator: ((r.condition_group?.logical_operator ?? "AND") as "AND" | "OR"),
      conditions: (r.condition_group?.conditions ?? []).map(normalizeCondition),
    },
    failureMessage: r.failure_message ?? "",
    priority: r.priority ?? 1,
    timeoutSeconds: r.timeout_seconds ?? 30,
    dependencies: (r.dependencies ?? []).map((d) => ({
      id: mockId("dep"),
      name: d.name,
      type: (d.type ?? "rule") as "rule" | "trigger" | "event",
    })),
  };
}

/** Convert a raw backend API response to the frontend DomainModel shape. */
export function normalizeDomainModel(raw: BackendDomainModel): DomainModel {
  // Derive tags from the backend status field so the card displays correctly.
  const status = (raw.status ?? "draft").toLowerCase();
  const derivedTags: string[] = [...(raw.tags ?? [])];
  if (status === "active" || status === "deployed") {
    if (!derivedTags.includes("DEPLOYED")) derivedTags.push("DEPLOYED");
    // Remove DRAFT tag if present
    const draftIdx = derivedTags.indexOf("DRAFT");
    if (draftIdx !== -1) derivedTags.splice(draftIdx, 1);
  } else if (status === "draft") {
    if (!derivedTags.includes("DRAFT")) derivedTags.push("DRAFT");
  }

  return {
    id: String(raw.id),
    name: raw.name,
    description: raw.description ?? "",
    industry: (raw.industry ?? "healthcare") as IndustryCategory,
    version: String(raw.version ?? 1),
    icon: raw.icon ?? "account_tree",
    tags: derivedTags,
    entities: (raw.entities ?? []).map(normalizeEntity),
    events: (raw.events ?? []).map(normalizeEvent),
    rules: (raw.rules ?? []).map(normalizeRule),
    semanticModels: [],
    versionHistory: [],
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
  };
}

// ── Denormalize: Frontend Creation Wizard → Backend ───────────────────────────

function buildActionConfig(a: ActionStep): Record<string, unknown> {
  switch (a.type) {
    case "apply_rule":
      return { ruleName: a.ruleName ?? "" };
    case "update_query":
      return { query: a.query ?? "" };
    case "trigger_event":
      return { eventName: a.eventName ?? "" };
    case "execute_python":
      return { pythonCode: a.pythonCode ?? "" };
    case "call_webhook":
      return {
        webhookUrl: a.webhookUrl ?? "",
        webhookMethod: a.webhookMethod ?? "POST",
        webhookAuthType: a.webhookAuthType ?? "none",
        webhookAuthValue: a.webhookAuthValue ?? "",
        webhookHeaders: a.webhookHeaders ?? [],
        webhookBody: a.webhookBody ?? "",
        webhookTimeout: a.webhookTimeout ?? 30,
        webhookRetries: a.webhookRetries ?? 0,
      };
    default:
      return {};
  }
}

/**
 * Build the entities payload for POST /domain-models or PUT /domain-models/{id}/entities.
 * Groups all selected table names as source tables under a single entity.
 */
export function buildEntitiesPayload(
  modelName: string,
  tableNames: string[],
): BackendEntity[] {
  if (tableNames.length === 0) return [];
  return [
    {
      name: modelName || "Default Entity",
      description: "Auto-generated entity from selected tables",
      source_tables: tableNames.map((name) => ({
        name,
        database_type: "PostgreSQL",
        column_count: null,
        linked_semantic_model_id: null,
      })),
    },
  ];
}

/**
 * Build the events payload for PUT /domain-models/{id}/events.
 * All actions are attached to the first event.
 */
export function buildEventsPayload(
  creationEvents: CreationEvent[],
  actions: ActionStep[],
): BackendEvent[] {
  return creationEvents.map((e, idx) => ({
    name: e.name,
    classification: e.classification,
    description: e.description,
    version: "1.0",
    data_selection: [],
    trigger_logic: {
      logical_operator: "AND",
      conditions: e.triggers.map((t) => ({
        entity: t.entity || null,
        field: t.field,
        operator: t.operator.toLowerCase().replace(/\s+/g, "_"),
        value: t.value,
      })),
    },
    actions:
      idx === 0
        ? actions.map((a, i) => ({
            type: a.type,
            label: a.label,
            config: buildActionConfig(a),
            order: i + 1,
          }))
        : [],
  }));
}
