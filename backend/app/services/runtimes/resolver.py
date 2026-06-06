"""
Runtime resolver — resolves the runtime configuration for pipeline execution.

Extracted from ExecutionOrchestrator to be a standalone utility.
Used by the ComponentOrchestrator and pipeline_service for runtime resolution.
"""

from __future__ import annotations

import logging
import os
from typing import Any
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.pipelines import Pipeline
from app.models.system_runtimes import SystemRuntime

logger = logging.getLogger(__name__)


def resolve_runtime(db: Session, pipeline_id: UUID, workspace_id: UUID) -> SystemRuntime:
    """
    Resolve the runtime configuration for pipeline execution.

    Resolution is controlled by RUNTIME_RESOLVE_MODE env var:
    - "system": Build runtime config directly from environment variables.
    - "user": Look up WorkspaceServiceConfig from the user's workspace.

    Returns a SystemRuntime object (may be in-memory, not persisted).
    """
    from app.models.workspace_service_configs import WorkspaceServiceConfig

    resolve_mode = os.environ.get("RUNTIME_RESOLVE_MODE", "system").lower()
    runtime_type = _determine_runtime_type(db, pipeline_id, workspace_id)

    if resolve_mode == "system":
        config = _build_config_from_env(runtime_type)
        if not config:
            raise HTTPException(
                status_code=404,
                detail=(
                    f"RUNTIME_RESOLVE_MODE=system but no env vars found for "
                    f"runtime_type '{runtime_type}'. Set the appropriate env vars."
                ),
            )

        runtime = SystemRuntime(
            name=f"{runtime_type}_from_env",
            runtime_type=runtime_type,
            config=config,
            status="active",
        )
        runtime.id = UUID("00000000-0000-0000-0000-000000000001")
        logger.info(
            "Resolved runtime from env: type=%s, account=%s",
            runtime_type, config.get("account", "N/A"),
        )
        return runtime

    elif resolve_mode == "user":
        workspace_config = (
            db.query(WorkspaceServiceConfig)
            .filter(
                WorkspaceServiceConfig.workspace_id == workspace_id,
                WorkspaceServiceConfig.service_type == runtime_type,
                WorkspaceServiceConfig.status == "active",
                WorkspaceServiceConfig.deleted_at.is_(None),
            )
            .first()
        )

        if workspace_config is None:
            raise HTTPException(
                status_code=404,
                detail=(
                    f"RUNTIME_RESOLVE_MODE=user but no active WorkspaceServiceConfig "
                    f"found for service_type='{runtime_type}' in this workspace."
                ),
            )

        merged_config: dict[str, Any] = {}
        if workspace_config.config:
            merged_config.update(workspace_config.config)
        if workspace_config.credentials:
            merged_config.update(workspace_config.credentials)

        runtime = SystemRuntime(
            name=workspace_config.name,
            runtime_type=runtime_type,
            config=merged_config,
            status="active",
        )
        runtime.id = workspace_config.id
        logger.info(
            "Resolved runtime from workspace config: type=%s, name=%s",
            runtime_type, workspace_config.name,
        )
        return runtime

    else:
        raise HTTPException(
            status_code=500,
            detail=f"Invalid RUNTIME_RESOLVE_MODE='{resolve_mode}'. Must be 'system' or 'user'.",
        )


def _determine_runtime_type(db: Session, pipeline_id: UUID, workspace_id: UUID) -> str:
    """Determine the runtime_type for a pipeline."""
    pipeline = (
        db.query(Pipeline)
        .filter(
            Pipeline.id == pipeline_id,
            Pipeline.workspace_id == workspace_id,
            Pipeline.deleted_at.is_(None),
        )
        .first()
    )

    if pipeline is None:
        raise HTTPException(status_code=404, detail="Pipeline not found")

    # 1. Direct FK on pipeline
    if pipeline.system_runtime_id:
        runtime = db.query(SystemRuntime).filter(SystemRuntime.id == pipeline.system_runtime_id).first()
        if runtime:
            return runtime.runtime_type

    # 2. From draft config
    drafts = pipeline.drafts or []
    if drafts:
        active_draft = drafts[-1]
        draft_config = active_draft.get("config", {})
        system_runtime_id = draft_config.get("system_runtime_id")
        if system_runtime_id:
            runtime = db.query(SystemRuntime).filter(SystemRuntime.id == system_runtime_id).first()
            if runtime:
                return runtime.runtime_type

    # 3. First active system runtime
    runtime = db.query(SystemRuntime).filter(SystemRuntime.status == "active").first()
    if runtime:
        return runtime.runtime_type

    # 4. Default
    return "snowflake"


def _build_config_from_env(runtime_type: str) -> dict[str, Any]:
    """Build runtime config dict from environment variables."""
    if runtime_type == "snowflake":
        account = os.environ.get("SNOWFLAKE_ACCOUNT")
        if not account:
            return {}
        return {
            "account": account,
            "user": os.environ.get("SNOWFLAKE_USER", ""),
            "auth_method": os.environ.get("SNOWFLAKE_AUTH_METHOD", "pat"),
            "pat_token": os.environ.get("SNOWFLAKE_PAT_TOKEN", ""),
            "password": os.environ.get("SNOWFLAKE_PASSWORD", ""),
            "role": os.environ.get("SNOWFLAKE_ROLE", ""),
            "warehouse": os.environ.get("SNOWFLAKE_WAREHOUSE", ""),
            "database": os.environ.get("SNOWFLAKE_DATABASE", ""),
            "schema": os.environ.get("SNOWFLAKE_SCHEMA", "PUBLIC"),
        }

    elif runtime_type == "databricks":
        host = os.environ.get("DATABRICKS_HOST")
        if not host:
            return {}
        return {
            "host": host,
            "token": os.environ.get("DATABRICKS_TOKEN", ""),
            "http_path": os.environ.get("DATABRICKS_HTTP_PATH", ""),
            "catalog": os.environ.get("DATABRICKS_CATALOG", ""),
            "schema": os.environ.get("DATABRICKS_SCHEMA", "default"),
        }

    elif runtime_type == "dataagentx":
        return {"runtime_type": "dataagentx"}

    else:
        prefix = runtime_type.upper() + "_"
        config: dict[str, Any] = {}
        for key, value in os.environ.items():
            if key.startswith(prefix):
                config_key = key[len(prefix):].lower()
                config[config_key] = value
        return config
