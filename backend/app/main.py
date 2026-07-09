"""
DataAgentX FastAPI Application — Entry Point.

Architecture:
- Routers are registered dynamically via ROUTER_REGISTRY (plug in / plug out)
- Middleware is applied in order (CORS → Envelope)
- Exception handlers provide consistent envelope error responses
- Models are imported to ensure Base.metadata knows all tables
"""

import logging
import sys

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config.settings import settings
from app.core.exceptions import register_exception_handlers

# ── Configure root logger so all app.* loggers emit to stdout ──
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
    stream=sys.stdout,
)

logger = logging.getLogger(__name__)

# ── Import ALL models so Base.metadata knows every table ──
# These will be populated as we build out domain models
from app.models import base  # noqa: F401

# ── Import runtime providers to trigger @register_runtime_provider decorators ──
import app.services.runtimes.providers  # noqa: F401

# ── Router Registry (plug in / plug out) ──
# Add new routers here — they'll be auto-registered on startup.
# Each entry: {"router": <APIRouter>, "prefix": str, "tags": list[str]}
from app.routers import (
    agents,
    agent_webhook_deliveries,
    ai_models,
    audit_logs,
    billing,
    cloud_credentials,
    code_generation,
    code_templates,
    connectors,
    contracts,
    data_sources,
    domain_models,
    git_sync,
    github,
    health,
    internal_logs,
    model_versions,
    node_types,
    notifications,
    operations,
    pipeline_dry_run,
    pipeline_projects,
    pipeline_validation,
    pipelines,
    policies,
    projects,
    prompts,
    recent_activity,
    reports,
    resource_permissions,
    s3_browser,
    schema_discovery,
    schema_lineage,
    semantic_models,
    snowflake,
    tools,
    system_runtimes,
    transfer_runs,
    users,
    workspace_members,
    workspace_services,
    workspaces,
)

ROUTER_REGISTRY = [
    # Health (no auth, no prefix versioning)
    {"router": health.router, "prefix": "", "tags": ["Health"]},
    # Internal (worker → FastAPI log push, no auth)
    {"router": internal_logs.router, "prefix": "", "tags": ["Internal"]},
    # ── Workspace Domain ──
    {"router": workspaces.router, "prefix": "/api/v1/workspaces", "tags": ["Workspaces"]},
    {"router": users.router, "prefix": "/api/v1/users", "tags": ["Users"]},
    {"router": workspace_services.router, "prefix": "/api/v1/workspace-services", "tags": ["Workspace Services"]},
    {"router": workspace_members.router, "prefix": "/api/v1/workspace-members", "tags": ["Workspace Members"]},
    {"router": github.router, "prefix": "/api/v1/github", "tags": ["GitHub"]},
    {"router": snowflake.router, "prefix": "/api/v1/snowflake", "tags": ["Snowflake"]},
    {"router": schema_discovery.router, "prefix": "/api/v1/schema-discovery", "tags": ["Schema Discovery"]},
    # ── Data Domain ──
    {"router": projects.router, "prefix": "/api/v1/projects", "tags": ["Projects"]},
    {"router": connectors.router, "prefix": "/api/v1/connectors", "tags": ["Connectors"]},
    {"router": code_templates.router, "prefix": "/api/v1/code-templates", "tags": ["Code Templates"]},
    {"router": code_generation.router, "prefix": "/api/v1/code-generation", "tags": ["Code Generation"]},
    {"router": data_sources.router, "prefix": "/api/v1/data-sources", "tags": ["Data Sources"]},
    {"router": transfer_runs.router, "prefix": "/api/v1/runs", "tags": ["Transfer Runs"]},
    # ── Pipeline & Agent Domain ──
    {"router": pipeline_projects.router, "prefix": "/api/v1/pipeline-projects", "tags": ["Pipeline Projects"]},
    {"router": cloud_credentials.router, "prefix": "/api/v1/pipeline-projects", "tags": ["Cloud Credentials"]},
    {"router": s3_browser.router, "prefix": "/api/v1/pipeline-projects", "tags": ["S3 Browser"]},
    {"router": pipelines.router, "prefix": "/api/v1/pipelines", "tags": ["Pipelines"]},
    {"router": pipeline_validation.router, "prefix": "/api/v1/pipelines", "tags": ["Pipeline Validation"]},
    {"router": pipeline_dry_run.router, "prefix": "/api/v1/pipelines", "tags": ["Pipeline Dry Run"]},
    {"router": system_runtimes.router, "prefix": "/api/v1/system-runtimes", "tags": ["System Runtimes"]},
    {"router": node_types.router, "prefix": "/api/v1/node-types", "tags": ["Node Types"]},
    {"router": agents.router, "prefix": "/api/v1/agents", "tags": ["Agents"]},
    {"router": tools.router, "prefix": "/api/v1/tools", "tags": ["Tools"]},
    {"router": prompts.router, "prefix": "/api/v1/prompts", "tags": ["Prompts"]},
    {"router": agent_webhook_deliveries.router, "prefix": "/api/v1/agent-webhook-deliveries", "tags": ["Agent Webhook Deliveries"]},
    # ── Remaining Domains ──
    {"router": ai_models.router, "prefix": "/api/v1/ai-models", "tags": ["AI Models"]},
    {"router": semantic_models.router, "prefix": "/api/v1/semantic-models", "tags": ["Semantic Models"]},
    {"router": domain_models.router, "prefix": "/api/v1/domain-models", "tags": ["Domain Models"]},
    {"router": model_versions.router, "prefix": "/api/v1/versions", "tags": ["Model Versions"]},
    {"router": policies.router, "prefix": "/api/v1/policies", "tags": ["Policies"]},
    {"router": operations.router, "prefix": "/api/v1/operations", "tags": ["Operations"]},
    {"router": notifications.router, "prefix": "/api/v1/notifications", "tags": ["Notifications"]},
    {"router": reports.router, "prefix": "/api/v1/reports", "tags": ["Reports"]},
    {"router": contracts.router, "prefix": "/api/v1/contracts", "tags": ["Contracts"]},
    {"router": audit_logs.router, "prefix": "/api/v1/audit-logs", "tags": ["Audit Logs"]},
    {"router": billing.router, "prefix": "/api/v1/billing", "tags": ["Billing"]},
    {"router": schema_lineage.router, "prefix": "/api/v1/schema-lineage", "tags": ["Schema Lineage"]},
    {"router": git_sync.router, "prefix": "/api/v1/git-sync", "tags": ["Git Sync"]},
    {"router": resource_permissions.router, "prefix": "/api/v1/resource-permissions", "tags": ["Resource Permissions"]},
    {"router": recent_activity.router, "prefix": "/api/v1/recent-activity", "tags": ["Recent Activity"]},
]


def create_app() -> FastAPI:
    """Application factory — creates and configures the FastAPI app."""
    app = FastAPI(
        title="DataAgentX API",
        version="1.0.0",
        docs_url="/api/docs",
        redoc_url="/api/redoc",
        openapi_url="/api/schema",
    )

    # ── CORS Middleware ──
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"] if settings.cors_allow_all_origins else settings.cors_allowed_origins,
        allow_credentials=settings.cors_allow_credentials,
        allow_methods=settings.cors_allow_methods,
        allow_headers=settings.cors_allow_headers,
    )

    # ── Exception Handlers ──
    register_exception_handlers(app)

    # ── Dynamic Router Registration ──
    for entry in ROUTER_REGISTRY:
        app.include_router(
            entry["router"],
            prefix=entry.get("prefix", ""),
            tags=entry.get("tags", []),
        )

    # ── Startup Event: Validate config ──
    @app.on_event("startup")
    def on_startup():
        """Validate configuration on startup. Schema is managed by Alembic migrations."""
        # Validate ENCRYPTION_KEY is configured
        if not settings.encryption_key:
            logger.warning(
                "ENCRYPTION_KEY is not set. Runtime credential encryption will not work. "
                "Set the ENCRYPTION_KEY environment variable before using system runtimes."
            )

    return app


# Create the app instance
app = create_app()
