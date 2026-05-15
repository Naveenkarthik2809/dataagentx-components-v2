"""
Base schema utilities and reusable JSONB sub-models.

Provides:
- Base schema config with ORM compatibility (from_attributes=True)
- All shared JSONB sub-models matching documented shapes in SCHEMA_PLAN.md
"""

import uuid
from datetime import datetime
from typing import Any, Optional

from pydantic import AliasChoices, BaseModel, ConfigDict, Field


# ─── Base Schema Config ───────────────────────────────────────────────────────


class SchemaBase(BaseModel):
    """Base schema with ORM compatibility enabled."""

    model_config = ConfigDict(from_attributes=True)


# ─── Workspace Sub-Models ─────────────────────────────────────────────────────


class WorkspaceLimits(BaseModel):
    """Nested limits within workspace settings."""

    max_users: int = 50
    max_pipelines: int = 100
    max_agents: int = 25
    max_datasources: int = 50
    max_storage_gb: int = 500


class WorkspaceSettings(BaseModel):
    """JSONB shape for workspaces.settings."""

    retention_days: int = 90
    sso_enabled: bool = False
    ip_allowlist: list[str] = []
    limits: WorkspaceLimits = WorkspaceLimits()


# ─── Connection Sub-Models ────────────────────────────────────────────────────


class AuthFieldValidation(BaseModel):
    """Validation rules for an auth field."""

    min: Optional[int] = None
    max: Optional[int] = None


class AuthField(BaseModel):
    """Single field within an auth method definition."""

    name: str
    label: str
    type: str
    required: bool = True
    sensitive: bool = False
    validation: Optional[AuthFieldValidation] = None


class AuthMethod(BaseModel):
    """JSONB shape for connections.auth_method."""

    name: str
    description: Optional[str] = None
    fields: list[AuthField] = []


class ColumnMapping(BaseModel):
    """Single column mapping entry."""

    source_column: Optional[str] = None
    target_column: Optional[str] = None
    transform: Optional[str] = None


class ScheduleConfig(BaseModel):
    """JSONB shape for connections.schedule_config."""

    cron: Optional[str] = None
    timezone: Optional[str] = None
    enabled: bool = False


class ConnectionTestResult(BaseModel):
    """JSONB shape for connections.last_test."""

    success: bool
    message: Optional[str] = None
    tested_at: Optional[str] = None


# ─── DataSource Sub-Models ────────────────────────────────────────────────────


class Column(BaseModel):
    """Column definition within a DataObject."""

    name: str
    data_type: str
    nullable: bool = True
    is_primary_key: bool = False
    is_pii: bool = False
    description: Optional[str] = None


class DataObject(BaseModel):
    """JSONB shape for data_sources.objects[] entries."""

    name: str
    type: str = "table"
    schema_name: Optional[str] = None
    database_name: Optional[str] = None
    row_count: Optional[int] = None
    size_bytes: Optional[int] = None
    quality_score: Optional[int] = None
    freshness_status: Optional[str] = None
    columns: list[Column] = []


# ─── Pipeline Sub-Models ──────────────────────────────────────────────────────


class NodePosition(BaseModel):
    """Position of a canvas node."""

    x: float = 0
    y: float = 0


class CanvasNode(BaseModel):
    """Single node in a pipeline draft canvas."""

    id: str
    type: str
    label: Optional[str] = None
    position: NodePosition = NodePosition()
    width: Optional[float] = None
    height: Optional[float] = None
    config: dict[str, Any] = {}


class CanvasConnection(BaseModel):
    """Single connection/edge between pipeline nodes."""

    model_config = ConfigDict(populate_by_name=True)

    id: str
    source_node: str = Field(
        validation_alias=AliasChoices("source_node", "sourceNodeId")
    )
    target_node: str = Field(
        validation_alias=AliasChoices("target_node", "targetNodeId")
    )
    source_handle: Optional[str] = Field(
        default=None, validation_alias=AliasChoices("source_handle", "sourceHandle")
    )
    target_handle: Optional[str] = Field(
        default=None, validation_alias=AliasChoices("target_handle", "targetHandle")
    )
    config: dict[str, Any] = {}


class VcsInfo(BaseModel):
    """VCS (version control) metadata for a pipeline draft or model."""

    commit_sha: Optional[str] = None
    commit_message: Optional[str] = None
    pushed_at: Optional[str] = None
    pushed_by: Optional[str] = None


class PipelineDraft(BaseModel):
    """JSONB shape for pipelines.drafts[] entries."""

    draft_id: Optional[str] = None
    branch: Optional[str] = None
    name: Optional[str] = None
    status: Optional[str] = None
    node_count: Optional[int] = None
    connection_count: Optional[int] = None
    saved_at: Optional[str] = None
    created_by: Optional[str] = None
    based_on_draft_id: Optional[str] = None
    vcs: Optional[VcsInfo] = None
    nodes: list[CanvasNode] = []
    connections: list[CanvasConnection] = []


# ─── Agent Sub-Models ─────────────────────────────────────────────────────────


class AgentPrompt(BaseModel):
    """JSONB shape for agents.prompts[] entries."""

    id: Optional[str] = None
    name: str
    template: Optional[str] = None
    variables: list[str] = []
    version: int = 1
    created_at: Optional[str] = None


class AgentTool(BaseModel):
    """JSONB shape for agents.tools[] entries."""

    id: Optional[str] = None
    name: str
    type: Optional[str] = None
    description: Optional[str] = None
    endpoint: Optional[str] = None
    auth: Optional[str] = None
    timeout_ms: Optional[int] = None
    tags: list[str] = []
    input_schema: dict[str, Any] = {}


class RagFile(BaseModel):
    """Single file within a RAG context."""

    id: Optional[str] = None
    name: str
    mime_type: Optional[str] = None
    storage_url: Optional[str] = None
    size_bytes: Optional[int] = None
    upload_status: Optional[str] = None
    checksum: Optional[str] = None
    uploaded_by: Optional[str] = None
    uploaded_at: Optional[str] = None


class RagContext(BaseModel):
    """JSONB shape for agents.rag_contexts[] entries."""

    id: Optional[str] = None
    name: str
    embedding_model: Optional[str] = None
    chunk_size: Optional[int] = None
    overlap_size: Optional[int] = None
    last_indexed_at: Optional[str] = None
    files: list[RagFile] = []


# ─── AI Model Sub-Models ──────────────────────────────────────────────────────


class AiCapability(BaseModel):
    """Single capability entry for an AI model."""

    name: str
    description: Optional[str] = None


class AiBenchmark(BaseModel):
    """Single benchmark entry for an AI model."""

    name: str
    score: Optional[float] = None
    dataset: Optional[str] = None
    evaluated_at: Optional[str] = None


class ResourceLimits(BaseModel):
    """Resource limits for AI model deployment."""

    cpu: Optional[str] = None
    memory_gb: Optional[int] = None
    gpu: Optional[str] = None


class AiDeployment(BaseModel):
    """JSONB shape for ai_models.deployment."""

    environment: Optional[str] = None
    status: Optional[str] = None
    replicas: Optional[int] = None
    resource_limits: Optional[ResourceLimits] = None
    health_endpoint: Optional[str] = None
    last_health_check: Optional[str] = None
    deployed_by: Optional[str] = None


# ─── Semantic Model Sub-Models ────────────────────────────────────────────────


class SemanticTable(BaseModel):
    """Single table entry in semantic_models.tables[]."""

    name: str
    schema_name: Optional[str] = None
    database: Optional[str] = None
    # Step 1: which data source this table came from
    connection_id: Optional[str] = None
    connection_name: Optional[str] = None
    columns: list[Column] = []


class SemanticMapping(BaseModel):
    """Single attribute-definition entry in semantic_models.mappings[]."""

    # Core mapping
    source: Optional[str] = None          # "table.column"
    target: Optional[str] = None          # business name
    transform: Optional[str] = None       # SQL expression
    # Step 2 attribute metadata
    entity_type: Optional[str] = None     # "dimension" | "measure"
    data_type: Optional[str] = None       # e.g. "string", "integer"
    governance_tags: list[str] = []       # ["PII", "PHI", "Sensitive", "General"]
    retention_policy: Optional[str] = None
    access_level: Optional[str] = None
    description: Optional[str] = None


class SemanticRelation(BaseModel):
    """Single relation entry in semantic_models.relations[]."""

    name: Optional[str] = None
    source_entity: Optional[str] = None
    target_entity: Optional[str] = None
    primary_key: Optional[str] = None     # source column used as join key
    foreign_key: Optional[str] = None     # target column used as join key
    cardinality: Optional[str] = None     # "1:1" | "1:N" | "N:1" | "N:M"
    join_type: Optional[str] = None       # "inner" | "left" | "right"
    join_condition: Optional[str] = None  # derived "{primaryKey} = {foreignKey}"


class SemanticValidationRule(BaseModel):
    """Single validation rule in semantic_models.validation_rules[]."""

    name: str
    description: Optional[str] = None
    target_entity: Optional[str] = None   # which entity this rule applies to
    condition: Optional[str] = None       # visual-mode condition string
    action: Optional[str] = None          # visual-mode action string
    expression: Optional[str] = None      # SQL expression (takes precedence)
    severity: Optional[str] = None        # "active" | "failing" | "disabled"


class SemanticMetric(BaseModel):
    """Single metric in semantic_models.metrics[]."""

    name: str
    entity: Optional[str] = None
    aggregation: Optional[str] = None     # "SUM" | "COUNT" | "AVG" | "MIN" | "MAX"
    data_type: Optional[str] = None       # "currency" | "integer" | "decimal" | "percentage"
    expression: Optional[str] = None      # SQL expression
    description: Optional[str] = None


class RlsRule(BaseModel):
    """Row-level security rule within semantic_models.security."""

    name: str
    entity: Optional[str] = None
    condition: Optional[str] = None
    roles: list[str] = []
    enabled: bool = True


class ColumnMasking(BaseModel):
    """Column masking rule within semantic_models.security."""

    column: str
    entity: Optional[str] = None
    data_type: Optional[str] = None
    pattern: Optional[str] = None
    exempt_roles: list[str] = []
    enabled: bool = True


class SemanticSecurity(BaseModel):
    """JSONB shape for semantic_models.security."""

    rls_rules: list[RlsRule] = []
    column_masking: list[ColumnMasking] = []


class SemanticVersion(BaseModel):
    """Version entry in semantic_models.versions[] or domain_models.versions[]."""

    version: int
    created_at: Optional[str] = None
    created_by: Optional[str] = None
    description: Optional[str] = None


# ─── Domain Model Sub-Models ─────────────────────────────────────────────────


class EntitySourceTable(BaseModel):
    """Source table reference within a domain entity."""

    name: str
    database_type: Optional[str] = None
    column_count: Optional[int] = None
    linked_semantic_model_id: Optional[str] = None


class DomainEntity(BaseModel):
    """Single entity in domain_models.entities[]."""

    name: str
    description: Optional[str] = None
    source_tables: list[EntitySourceTable] = []


class EventCondition(BaseModel):
    """Single condition in trigger logic."""

    field: str
    operator: str
    value: Optional[str] = None


class TriggerLogic(BaseModel):
    """Trigger logic for a domain event."""

    logical_operator: str = "AND"
    conditions: list[EventCondition] = []


class EventDataSelection(BaseModel):
    """Data selection entry for a domain event."""

    source_entity: Optional[str] = None
    attribute: Optional[str] = None
    alias: Optional[str] = None


class EventAction(BaseModel):
    """Action within a domain event."""

    type: str
    label: Optional[str] = None
    config: dict[str, Any] = {}
    order: Optional[int] = None


class DomainEvent(BaseModel):
    """Single event in domain_models.events[]."""

    name: str
    classification: Optional[str] = None
    description: Optional[str] = None
    version: Optional[str] = None
    data_selection: list[EventDataSelection] = []
    trigger_logic: Optional[TriggerLogic] = None
    actions: list[EventAction] = []


class RuleDependency(BaseModel):
    """Dependency reference for a domain rule."""

    name: str
    type: Optional[str] = None


class RuleConditionGroup(BaseModel):
    """Condition group for a domain rule."""

    logical_operator: str = "AND"
    conditions: list[EventCondition] = []


class DomainRule(BaseModel):
    """Single rule in domain_models.rules[]."""

    name: str
    description: Optional[str] = None
    version: Optional[str] = None
    failure_message: Optional[str] = None
    priority: Optional[int] = None
    timeout_seconds: Optional[int] = None
    condition_group: Optional[RuleConditionGroup] = None
    dependencies: list[RuleDependency] = []


# ─── Policy Sub-Models ────────────────────────────────────────────────────────


class PolicyCondition(BaseModel):
    """Single condition in a policy rule."""

    field: str
    operator: str
    value: Optional[str] = None


class PolicyAction(BaseModel):
    """Action to take when a policy rule triggers."""

    type: str
    config: dict[str, Any] = {}


class PolicyRule(BaseModel):
    """Single rule in policies.rules[]."""

    name: str
    type: Optional[str] = None
    priority: Optional[int] = None
    status: Optional[str] = None
    conditions: list[PolicyCondition] = []
    actions: list[PolicyAction] = []
    last_triggered_at: Optional[str] = None


# ─── Operations Sub-Models ────────────────────────────────────────────────────


class Alert(BaseModel):
    """Single alert in operations.alerts[]."""

    id: Optional[str] = None
    severity: Optional[str] = None
    title: Optional[str] = None
    message: Optional[str] = None
    source: Optional[str] = None
    status: Optional[str] = None
    triggered_at: Optional[str] = None
    acknowledged_at: Optional[str] = None
    resolved_at: Optional[str] = None


class HealthStatus(BaseModel):
    """Single health entry in operations.health[]."""

    service: Optional[str] = None
    status: Optional[str] = None
    latency_ms: Optional[int] = None
    last_check_at: Optional[str] = None


class MetricValue(BaseModel):
    """Single metric in operations.metrics[]."""

    name: Optional[str] = None
    value: Optional[float] = None
    unit: Optional[str] = None
    timestamp: Optional[str] = None


# ─── Report Sub-Models ────────────────────────────────────────────────────────


class ReportQuery(BaseModel):
    """JSONB shape for reports.query."""

    sql: Optional[str] = None
    source: Optional[str] = None
    parameters: dict[str, Any] = {}


class ReportFilter(BaseModel):
    """JSONB shape for reports.filters."""

    date_range: Optional[dict[str, str]] = None
    dimensions: list[str] = []
    conditions: list[dict[str, Any]] = []


class ReportColumn(BaseModel):
    """Single column in reports.columns[]."""

    name: str
    type: Optional[str] = None
    label: Optional[str] = None
    visible: bool = True


class Dashboard(BaseModel):
    """Single dashboard in reports.dashboards[]."""

    id: Optional[str] = None
    name: Optional[str] = None
    type: Optional[str] = None
    config: dict[str, Any] = {}


class ContractCheck(BaseModel):
    """Single check in contracts.checks[]."""

    name: str
    type: Optional[str] = None
    expression: Optional[str] = None
    threshold: Optional[float] = None
    status: Optional[str] = None


class ContractRun(BaseModel):
    """Single run in contracts.runs[]."""

    run_id: Optional[str] = None
    status: Optional[str] = None
    score: Optional[float] = None
    ran_at: Optional[str] = None
    checks_passed: Optional[int] = None
    checks_failed: Optional[int] = None


# ─── Admin Sub-Models ─────────────────────────────────────────────────────────


class AuditMetadata(BaseModel):
    """JSONB shape for audit_logs.metadata."""

    before: Optional[dict[str, Any]] = None
    after: Optional[dict[str, Any]] = None
    diff: list[str] = []


class BillingLineItem(BaseModel):
    """Single line item in billing.line_items[]."""

    description: Optional[str] = None
    quantity: Optional[float] = None
    unit_price: Optional[float] = None
    amount: Optional[float] = None


class UsageSnapshot(BaseModel):
    """JSONB shape for billing.usage_snapshot."""

    pipelines_run: Optional[int] = None
    agent_calls: Optional[int] = None
    tokens_used: Optional[int] = None
    storage_gb: Optional[int] = None
    api_requests: Optional[int] = None


# ─── Schema Lineage Sub-Models ────────────────────────────────────────────────


class SchemaField(BaseModel):
    """Single field in schema_lineage.fields[]."""

    name: str
    data_type: Optional[str] = None
    nullable: bool = True
    description: Optional[str] = None


class SchemaVersion(BaseModel):
    """Single version in schema_lineage.versions[]."""

    version: int
    created_at: Optional[str] = None
    created_by: Optional[str] = None
    changes: list[str] = []


class LineageEdge(BaseModel):
    """Single edge in schema_lineage.lineage_edges[]."""

    name: Optional[str] = None
    source_entity: str
    target_entity: str
    cardinality: Optional[str] = None
    source_field: Optional[str] = None
    target_field: Optional[str] = None
    integrity_rule: Optional[str] = None


# ─── Project Sub-Models ───────────────────────────────────────────────────────


class ProjectResource(BaseModel):
    """Single resource in projects.resources[]."""

    resource_type: str
    resource_id: str


# ─── Permission Sub-Model ─────────────────────────────────────────────────────


class Permission(BaseModel):
    """Single permission entry (resource + action + effect)."""

    resource: str
    action: str
    effect: str = "allow"


# ─── Transfer Run Sub-Models ──────────────────────────────────────────────────


class TransferRunMetrics(BaseModel):
    """JSONB shape for transfer_runs.metrics (varies by runner_type)."""

    rows_extracted: Optional[int] = None
    rows_transformed: Optional[int] = None
    rows_loaded: Optional[int] = None
    rows_in: Optional[int] = None
    rows_out: Optional[int] = None
    rows_failed: Optional[int] = None
    bytes_transferred: Optional[int] = None
    tokens_used: Optional[int] = None
    steps_completed: Optional[int] = None


class TransferRunTask(BaseModel):
    """Single task in transfer_runs.tasks[]."""

    name: Optional[str] = None
    status: Optional[str] = None
    started_at: Optional[str] = None
    completed_at: Optional[str] = None
    error: Optional[str] = None


# ─── Notification Sub-Model ───────────────────────────────────────────────────


class NotificationPayload(BaseModel):
    """JSONB shape for notifications.payload."""

    title: Optional[str] = None
    body: Optional[str] = None
    link: Optional[str] = None
    icon: Optional[str] = None
    data: dict[str, Any] = {}
