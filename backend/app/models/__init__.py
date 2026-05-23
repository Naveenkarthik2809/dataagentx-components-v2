"""
Models package — all SQLAlchemy models are imported here to ensure
Base.metadata knows every table before create_all is called.

New domain models are added by importing them in this file.
"""

from app.models.base import Base, BaseModel, AppendOnlyBase, SoftDeleteMixin

# Domain models — import to register with Base.metadata
from app.models.workspaces import Workspace, User, WorkspaceMember  # noqa: F401
from app.models.data import ConnectorCatalog, CodeTemplate, Project, DataSource, TransferRun  # noqa: F401
from app.models.pipeline_projects import PipelineProject  # noqa: F401
from app.models.pipelines import Pipeline  # noqa: F401
from app.models.pipeline_components import PipelineComponent  # noqa: F401
from app.models.system_runtimes import SystemRuntime  # noqa: F401
from app.models.node_type_definitions import NodeTypeDefinition  # noqa: F401
from app.models.node_config_schemas import NodeConfigSchema  # noqa: F401
from app.models.agents import Agent, AgentWebhookDelivery  # noqa: F401
from app.models.tools import Tool  # noqa: F401
from app.models.prompts import Prompt  # noqa: F401
from app.models.ai_models import AiModel  # noqa: F401
from app.models.semantic import SemanticModel, DomainModel  # noqa: F401
from app.models.model_version import ModelVersion  # noqa: F401
from app.models.rules import Policy  # noqa: F401
from app.models.operations import Operation, Notification  # noqa: F401
from app.models.reports import Report, Contract  # noqa: F401
from app.models.admin import AuditLog, Billing, SchemaLineage, StatusHistory  # noqa: F401
from app.models.workspace_service_configs import WorkspaceServiceConfig  # noqa: F401
from app.models.cloud_credentials import CloudCredential  # noqa: F401

__all__ = ["Base", "BaseModel", "AppendOnlyBase", "SoftDeleteMixin"]
