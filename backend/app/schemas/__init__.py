"""
Pydantic schemas package — exports all Create/Update/Response schemas and JSONB sub-models.
"""

# ─── Base utilities and JSONB sub-models ──────────────────────────────────────
from app.schemas.base import (
    SchemaBase,
    # Workspace sub-models
    WorkspaceLimits,
    WorkspaceSettings,
    # Connection sub-models
    AuthField,
    AuthFieldValidation,
    AuthMethod,
    ColumnMapping,
    ConnectionTestResult,
    ScheduleConfig,
    # DataSource sub-models
    Column,
    DataObject,
    # Pipeline sub-models
    CanvasConnection,
    CanvasNode,
    NodePosition,
    PipelineDraft,
    VcsInfo,
    # Agent sub-models
    AgentPrompt,
    AgentTool,
    RagContext,
    RagFile,
    # AI Model sub-models
    AiBenchmark,
    AiCapability,
    AiDeployment,
    ResourceLimits,
    # Semantic Model sub-models
    ColumnMasking,
    RlsRule,
    SemanticMapping,
    SemanticMetric,
    SemanticRelation,
    SemanticSecurity,
    SemanticTable,
    SemanticValidationRule,
    SemanticVersion,
    # Domain Model sub-models
    DomainEntity,
    DomainEvent,
    DomainRule,
    EntitySourceTable,
    EventAction,
    EventCondition,
    EventDataSelection,
    RuleConditionGroup,
    RuleDependency,
    TriggerLogic,
    # Policy sub-models
    PolicyAction,
    PolicyCondition,
    PolicyRule,
    # Operations sub-models
    Alert,
    HealthStatus,
    MetricValue,
    NotificationPayload,
    # Report sub-models
    ContractCheck,
    ContractRun,
    Dashboard,
    ReportColumn,
    ReportFilter,
    ReportQuery,
    # Admin sub-models
    AuditMetadata,
    BillingLineItem,
    LineageEdge,
    SchemaField,
    SchemaVersion,
    UsageSnapshot,
    # Project sub-models
    ProjectResource,
    # Permission sub-model
    Permission,
    # TransferRun sub-models
    TransferRunMetrics,
    TransferRunTask,
)

# ─── Workspace domain schemas ────────────────────────────────────────────────
from app.schemas.workspaces import (
    UserCreate,
    UserResponse,
    UserUpdate,
    WorkspaceCreate,
    WorkspaceResponse,
    WorkspaceUpdate,
)

# ─── Data domain schemas ─────────────────────────────────────────────────────
from app.schemas.data import (
    ConnectionCreate,
    ConnectionResponse,
    ConnectionUpdate,
    DataEndpointCreate,
    DataEndpointResponse,
    DataEndpointUpdate,
    ProjectCreate,
    ProjectResponse,
    ProjectUpdate,
    TransferRunCreate,
    TransferRunResponse,
    TransferRunUpdate,
)

# ─── Pipeline domain schemas ─────────────────────────────────────────────────
from app.schemas.pipelines import (
    PipelineCreate,
    PipelineResponse,
    PipelineUpdate,
)

# ─── Pipeline Project domain schemas ─────────────────────────────────────────
from app.schemas.pipeline_projects import (
    PipelineProjectCreate,
    PipelineProjectResponse,
    PipelineProjectUpdate,
)

# ─── Pipeline Component domain schemas ───────────────────────────────────────
from app.schemas.pipeline_components import (
    PipelineComponentCreate,
    PipelineComponentResponse,
    PipelineComponentUpdate,
)

# ─── System Runtime domain schemas ───────────────────────────────────────────
from app.schemas.system_runtimes import (
    SystemRuntimeCreate,
    SystemRuntimeResponse,
    SystemRuntimeUpdate,
)

# ─── Node Type Definition domain schemas ─────────────────────────────────────
from app.schemas.node_type_definitions import (
    NodeConfigSchemaResponse,
    NodeTypeDefinitionResponse,
)

# ─── Execution domain schemas ────────────────────────────────────────────────
from app.schemas.execution import (
    AggregateMetrics,
    DataPreviewResponse,
    DDLRequest,
    DDLResponse,
    ExecutionMetricsResponse,
    ExecutionOptions,
    LogEntry,
    NodeMetrics,
    SchemaDiscoveryRequest,
    SchemaDiscoveryResponse,
)

# ─── Agent domain schemas ────────────────────────────────────────────────────
from app.schemas.agents import (
    AgentCreate,
    AgentResponse,
    AgentUpdate,
    AgentWebhookDeliveryCreate,
    AgentWebhookDeliveryResponse,
    AgentWebhookDeliveryUpdate,
)

# ─── AI Models domain schemas ────────────────────────────────────────────────
from app.schemas.ai_models import (
    AiModelCreate,
    AiModelResponse,
    AiModelUpdate,
)

# ─── Semantic & Domain model schemas ─────────────────────────────────────────
from app.schemas.semantic import (
    DomainModelCreate,
    DomainModelResponse,
    DomainModelUpdate,
    SemanticModelCreate,
    SemanticModelResponse,
    SemanticModelUpdate,
)

# ─── Rules domain schemas ────────────────────────────────────────────────────
from app.schemas.rules import (
    PolicyCreate,
    PolicyResponse,
    PolicyUpdate,
)

# ─── Operations domain schemas ───────────────────────────────────────────────
from app.schemas.operations import (
    NotificationCreate,
    NotificationResponse,
    NotificationUpdate,
    OperationCreate,
    OperationResponse,
    OperationUpdate,
)

# ─── Reports domain schemas ──────────────────────────────────────────────────
from app.schemas.reports import (
    ContractCreate,
    ContractResponse,
    ContractUpdate,
    ReportCreate,
    ReportResponse,
    ReportUpdate,
)

# ─── Workspace Service Config domain schemas ─────────────────────────────────
from app.schemas.workspace_service_configs import (
    WorkspaceServiceConfigCreate,
    WorkspaceServiceConfigResponse,
    WorkspaceServiceConfigUpdate,
)

# ─── Admin domain schemas ────────────────────────────────────────────────────
from app.schemas.admin import (
    AuditLogCreate,
    AuditLogResponse,
    BillingCreate,
    BillingResponse,
    BillingUpdate,
    SchemaLineageCreate,
    SchemaLineageResponse,
    SchemaLineageUpdate,
    StatusHistoryCreate,
    StatusHistoryResponse,
)
