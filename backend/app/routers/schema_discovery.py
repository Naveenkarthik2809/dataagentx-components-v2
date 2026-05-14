"""
Generic Schema Discovery router — runtime-agnostic schema browsing.

Frontend sends `runtime_id` (the system runtime UUID from the pipeline).
Backend looks up the SystemRuntime record to get the runtime_type, then
resolves the actual connection config based on RUNTIME_RESOLVE_MODE:

- "system": Builds config from environment variables (SNOWFLAKE_*, etc.)
- "user": Loads from workspace's configured service (workspace_service_configs table)

Endpoints:
- POST /tree — full database → schema → table tree
- POST /columns — column definitions for a specific table
- POST /preview — preview table data (first N rows)

🔒 PROTECTED: All endpoints require Keycloak JWT authentication + workspace context
"""

import os
import logging
from typing import Any, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.models.system_runtimes import SystemRuntime
from app.models.workspace_service_configs import WorkspaceServiceConfig
from app.services.runtimes.credential_encryptor import CredentialEncryptor
from app.services.runtimes.factory import get_runtime_provider

logger = logging.getLogger(__name__)

router = APIRouter()


# ─── Helpers ──────────────────────────────────────────────────────────────────


def _get_encryptor() -> CredentialEncryptor:
    """Build a CredentialEncryptor using the configured encryption key."""
    encryption_key = os.environ.get("ENCRYPTION_KEY", "")
    if not encryption_key:
        raise HTTPException(
            status_code=500,
            detail="ENCRYPTION_KEY is not configured on the server.",
        )
    return CredentialEncryptor(encryption_key)


def _resolve_execution_mode() -> str:
    """Resolve the runtime resolution mode from environment."""
    return os.environ.get("PIPELINE_EXECUTION_MODE") or os.environ.get("RUNTIME_RESOLVE_MODE", "system")


def _get_runtime_type_from_id(db: Session, runtime_id: str) -> str:
    """Look up the runtime_type from a system runtime ID.

    Args:
        db: Database session
        runtime_id: UUID of the system runtime

    Returns:
        The runtime_type string (e.g., "snowflake", "databricks")

    Raises:
        HTTPException 404 if runtime not found.
    """
    runtime = (
        db.query(SystemRuntime)
        .filter(SystemRuntime.id == UUID(runtime_id))
        .first()
    )
    if not runtime:
        raise HTTPException(status_code=404, detail=f"System runtime '{runtime_id}' not found.")
    return runtime.runtime_type


def _build_config_from_env(runtime_type: str) -> dict | None:
    """Build a runtime provider config from environment variables.

    When RUNTIME_RESOLVE_MODE=system, the runtime config is sourced
    directly from env vars (SNOWFLAKE_*, DATABRICKS_*, etc.).

    Returns:
        A config dict if env vars are present, None otherwise.
    """
    if runtime_type == "snowflake":
        account = os.environ.get("SNOWFLAKE_ACCOUNT")
        user = os.environ.get("SNOWFLAKE_USER")
        if not account or not user:
            return None

        config = {
            "account": account,
            "user": user,
            "auth_method": os.environ.get("SNOWFLAKE_AUTH_METHOD", "password"),
        }

        # Map credentials based on auth method
        auth_method = config["auth_method"]
        if auth_method == "pat":
            pat_token = os.environ.get("SNOWFLAKE_PAT_TOKEN")
            if pat_token:
                config["pat_token"] = pat_token
        elif auth_method == "oauth":
            token = os.environ.get("SNOWFLAKE_TOKEN")
            if token:
                config["token"] = token
        elif auth_method == "key_pair":
            private_key = os.environ.get("SNOWFLAKE_PRIVATE_KEY")
            if private_key:
                config["private_key"] = private_key
            passphrase = os.environ.get("SNOWFLAKE_PASSPHRASE")
            if passphrase:
                config["passphrase"] = passphrase
        else:
            password = os.environ.get("SNOWFLAKE_PASSWORD")
            if password:
                config["password"] = password

        # Optional connection parameters
        for env_key, config_key in [
            ("SNOWFLAKE_WAREHOUSE", "warehouse"),
            ("SNOWFLAKE_DATABASE", "database"),
            ("SNOWFLAKE_SCHEMA", "schema"),
            ("SNOWFLAKE_ROLE", "role"),
        ]:
            value = os.environ.get(env_key)
            if value:
                config[config_key] = value

        return config

    # Extend for other runtime types as needed (databricks, bigquery, etc.)
    return None


def _resolve_runtime_provider(
    db: Session,
    workspace_id: UUID,
    runtime_id: str,
):
    """Resolve and instantiate the correct runtime provider.

    Uses runtime_id to look up the runtime_type, then resolves config:
    - "system" mode: from env vars
    - "user" mode: from workspace service configuration

    Args:
        db: Database session
        workspace_id: Current workspace UUID
        runtime_id: System runtime UUID (used to determine runtime_type)

    Returns:
        A tuple of (provider_instance, runtime_type, resolution_mode)
    """
    mode = _resolve_execution_mode()
    runtime_type = _get_runtime_type_from_id(db, runtime_id)

    # ── SYSTEM mode: use env vars ──
    if mode == "system":
        config = _build_config_from_env(runtime_type)
        if not config:
            raise HTTPException(
                status_code=500,
                detail=(
                    f"RUNTIME_RESOLVE_MODE is 'system' but required env vars for "
                    f"runtime type '{runtime_type}' are missing. "
                    f"Check your environment configuration."
                ),
            )
        provider = get_runtime_provider(runtime_type, config)
        provider.create_session(config)
        return provider, runtime_type, "system"

    # ── USER mode: load from workspace service configuration ──
    elif mode == "user":
        encryptor = _get_encryptor()

        service_config = (
            db.query(WorkspaceServiceConfig)
            .filter(
                WorkspaceServiceConfig.workspace_id == workspace_id,
                WorkspaceServiceConfig.service_type == runtime_type,
                WorkspaceServiceConfig.status == "active",
            )
            .first()
        )

        if not service_config:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"No active {runtime_type} configuration found for this workspace. "
                    f"Configure in Settings → Workspace Services."
                ),
            )

        provider_config = _build_provider_config_from_service(service_config, encryptor)
        provider_config = _normalize_provider_config(provider_config, runtime_type)
        provider = get_runtime_provider(runtime_type, provider_config)
        provider.create_session(provider_config)
        return provider, runtime_type, "user"

    else:
        raise HTTPException(
            status_code=500,
            detail=f"Invalid RUNTIME_RESOLVE_MODE: '{mode}'. Must be 'system' or 'user'.",
        )


def _build_provider_config_from_service(
    service_config: WorkspaceServiceConfig,
    encryptor: CredentialEncryptor,
) -> dict:
    """Build a runtime provider config dict from a WorkspaceServiceConfig."""
    config = dict(service_config.config or {})
    credentials = encryptor.decrypt_config(dict(service_config.credentials or {}))

    provider_config = {
        "account": _extract_account_from_url(config.get("account_url", "")),
        "user": config.get("username") or credentials.get("username", ""),
        "auth_method": service_config.auth_method,
    }

    if service_config.auth_method == "manual":
        provider_config["password"] = credentials.get("password", "")
    elif service_config.auth_method == "oauth":
        provider_config["token"] = credentials.get("token", "")
    elif service_config.auth_method == "pat":
        provider_config["pat_token"] = credentials.get("pat_token", "")

    for key in ("warehouse", "database", "schema", "role"):
        if config.get(key):
            provider_config[key] = config[key]

    return provider_config


def _extract_account_from_url(account_url: str) -> str:
    """Extract the Snowflake account identifier from a full URL."""
    url = account_url.strip()
    if "://" in url:
        url = url.split("://", 1)[1]
    url = url.rstrip("/")
    if ".snowflakecomputing.com" in url:
        url = url.replace(".snowflakecomputing.com", "")
    return url


def _normalize_provider_config(config: dict, runtime_type: str) -> dict:
    """Normalize config field names to match provider expectations."""
    if runtime_type == "snowflake":
        normalized = dict(config)

        if "account" not in normalized:
            if "account_url" in normalized:
                normalized["account"] = _extract_account_from_url(normalized["account_url"])
            elif "account_identifier" in normalized:
                normalized["account"] = normalized["account_identifier"]
            elif "host" in normalized:
                normalized["account"] = _extract_account_from_url(normalized["host"])

        if "user" not in normalized:
            if "username" in normalized:
                normalized["user"] = normalized["username"]

        if "auth_method" not in normalized:
            if "password" in normalized:
                normalized["auth_method"] = "password"
            elif "private_key" in normalized:
                normalized["auth_method"] = "key_pair"
            elif "token" in normalized:
                normalized["auth_method"] = "oauth"
            elif "pat_token" in normalized:
                normalized["auth_method"] = "pat"
            else:
                normalized["auth_method"] = "password"

        if not normalized.get("account"):
            available_keys = [k for k in normalized.keys() if k not in ("password", "private_key", "token", "pat_token", "secret", "passphrase")]
            raise ValueError(
                f"Snowflake config is missing 'account'. "
                f"Available config keys: {available_keys}."
            )
        if not normalized.get("user"):
            raise ValueError("Snowflake config is missing 'user'.")

        return normalized

    return config


# ─── Request/Response Schemas ─────────────────────────────────────────────────


class SchemaDiscoveryRequest(BaseModel):
    """Base request for schema discovery operations."""
    runtime_id: str = Field(
        ...,
        description="System runtime ID (UUID). Used to determine runtime_type dynamically.",
    )


class SchemaTreeRequest(SchemaDiscoveryRequest):
    """Request for full schema tree discovery."""
    pass


class ColumnsRequest(SchemaDiscoveryRequest):
    """Request for table column discovery."""
    database: str = Field(..., description="Database name")
    schema_name: str = Field(..., alias="schema", description="Schema name")
    table: str = Field(..., description="Table name")

    model_config = {"populate_by_name": True}


class PreviewRequest(SchemaDiscoveryRequest):
    """Request for table data preview."""
    database: str = Field(..., description="Database name")
    schema_name: str = Field(..., alias="schema", description="Schema name")
    table: str = Field(..., description="Table name")
    limit: int = Field(default=50, ge=1, le=1000, description="Max rows to return")

    model_config = {"populate_by_name": True}


class SchemaTreeResponse(BaseModel):
    """Full schema tree response."""
    databases: list[dict[str, Any]] = Field(default_factory=list)
    runtime_type: str
    resolution_mode: str
    message: str = ""


class ColumnsResponse(BaseModel):
    """Column definitions response."""
    database: str
    schema_name: str = Field(alias="schema")
    table: str
    columns: list[dict[str, Any]] = Field(default_factory=list)
    runtime_type: str
    resolution_mode: str

    model_config = {"populate_by_name": True}


class PreviewResponse(BaseModel):
    """Table preview response."""
    database: str
    schema_name: str = Field(alias="schema")
    table: str
    columns: list[str] = Field(default_factory=list)
    rows: list[dict[str, Any]] = Field(default_factory=list)
    row_count: int = 0
    runtime_type: str
    resolution_mode: str

    model_config = {"populate_by_name": True}


# ─── Endpoints ────────────────────────────────────────────────────────────────


@router.post("/tree", response_model=SchemaTreeResponse)
async def discover_schema_tree(
    body: SchemaTreeRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Discover the full database → schema → table tree."""
    try:
        provider, runtime_type, resolution_mode = _resolve_runtime_provider(
            db, ctx.workspace_id, body.runtime_id
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Failed to resolve runtime provider: %s", e)
        raise HTTPException(status_code=500, detail=f"Failed to connect to runtime: {str(e)}")

    try:
        # Level 1: Discover databases
        db_result = provider.discover_schema(level="databases")
        databases_list = db_result.get("items", [])

        # Level 2 & 3: For each database, discover schemas and tables
        tree = []
        for db_name in databases_list:
            try:
                schema_result = provider.discover_schema(level="schemas", database=db_name)
                schemas_list = schema_result.get("items", [])

                schema_nodes = []
                for schema_name in schemas_list:
                    try:
                        tables_result = provider.discover_schema(
                            level="tables", database=db_name, schema=schema_name
                        )
                        tables_list = tables_result.get("items", [])
                        schema_nodes.append({
                            "name": schema_name,
                            "tables": [{"name": t} for t in tables_list],
                        })
                    except Exception as e:
                        logger.warning(
                            "Failed to discover tables for %s.%s: %s",
                            db_name, schema_name, e,
                        )
                        schema_nodes.append({"name": schema_name, "tables": []})

                tree.append({"name": db_name, "schemas": schema_nodes})
            except Exception as e:
                logger.warning("Failed to discover schemas for %s: %s", db_name, e)
                tree.append({"name": db_name, "schemas": []})

        return SchemaTreeResponse(
            databases=tree,
            runtime_type=runtime_type,
            resolution_mode=resolution_mode,
        )

    except Exception as e:
        logger.error("Schema tree discovery failed: %s", e)
        raise HTTPException(status_code=500, detail=f"Schema discovery failed: {str(e)}")
    finally:
        try:
            if hasattr(provider, "close_session"):
                provider.close_session()
        except Exception:
            pass


@router.post("/columns", response_model=ColumnsResponse)
async def discover_columns(
    body: ColumnsRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Discover column definitions for a specific table."""
    try:
        provider, runtime_type, resolution_mode = _resolve_runtime_provider(
            db, ctx.workspace_id, body.runtime_id
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Failed to resolve runtime provider: %s", e)
        raise HTTPException(status_code=500, detail=f"Failed to connect to runtime: {str(e)}")

    try:
        result = provider.discover_schema(
            level="table_details",
            database=body.database,
            schema=body.schema_name,
            table=body.table,
        )

        columns = result.get("columns", [])

        return ColumnsResponse(
            database=body.database,
            schema=body.schema_name,
            table=body.table,
            columns=columns,
            runtime_type=runtime_type,
            resolution_mode=resolution_mode,
        )

    except Exception as e:
        logger.error("Column discovery failed for %s.%s.%s: %s", body.database, body.schema_name, body.table, e)
        raise HTTPException(status_code=500, detail=f"Column discovery failed: {str(e)}")
    finally:
        try:
            if hasattr(provider, "close_session"):
                provider.close_session()
        except Exception:
            pass


@router.post("/preview", response_model=PreviewResponse)
async def preview_table_data(
    body: PreviewRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Preview table data (first N rows)."""
    try:
        provider, runtime_type, resolution_mode = _resolve_runtime_provider(
            db, ctx.workspace_id, body.runtime_id
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Failed to resolve runtime provider: %s", e)
        raise HTTPException(status_code=500, detail=f"Failed to connect to runtime: {str(e)}")

    try:
        fqn = f'"{body.database}"."{body.schema_name}"."{body.table}"'
        preview_sql = f"SELECT * FROM {fqn} LIMIT {body.limit}"

        if hasattr(provider, "_session") and provider._session:
            rows = provider._session.sql(preview_sql).collect()
            if rows:
                columns = list(rows[0].asDict().keys()) if hasattr(rows[0], "asDict") else []
                row_data = []
                for row in rows:
                    row_dict = row.asDict() if hasattr(row, "asDict") else {}
                    cleaned = {}
                    for k, v in row_dict.items():
                        if v is None:
                            cleaned[k] = None
                        elif isinstance(v, (str, int, float, bool)):
                            cleaned[k] = v
                        else:
                            cleaned[k] = str(v)
                    row_data.append(cleaned)

                return PreviewResponse(
                    database=body.database,
                    schema=body.schema_name,
                    table=body.table,
                    columns=columns,
                    rows=row_data,
                    row_count=len(row_data),
                    runtime_type=runtime_type,
                    resolution_mode=resolution_mode,
                )

        return PreviewResponse(
            database=body.database,
            schema=body.schema_name,
            table=body.table,
            columns=[],
            rows=[],
            row_count=0,
            runtime_type=runtime_type,
            resolution_mode=resolution_mode,
        )

    except Exception as e:
        logger.error("Preview failed for %s.%s.%s: %s", body.database, body.schema_name, body.table, e)
        raise HTTPException(status_code=500, detail=f"Table preview failed: {str(e)}")
    finally:
        try:
            if hasattr(provider, "close_session"):
                provider.close_session()
        except Exception:
            pass


# ─── DDL Execution ────────────────────────────────────────────────────────────


class DDLColumnDef(BaseModel):
    """Column definition for DDL operations."""
    name: str = Field(..., description="Column name")
    data_type: str = Field(..., description="SQL data type (e.g., VARCHAR, INTEGER)")
    nullable: bool = Field(default=True, description="Whether the column allows NULL")
    default: Optional[str] = Field(None, description="Default value expression")


class CreateTableRequest(BaseModel):
    """Request to create a table on the runtime."""
    runtime_id: str = Field(..., description="System runtime ID")
    database: str = Field(..., description="Database name")
    schema_name: str = Field(..., alias="schema", description="Schema name")
    table_name: str = Field(..., description="Table name to create")
    columns: list[DDLColumnDef] = Field(..., min_length=1, description="Column definitions")
    table_type: str = Field(default="permanent", description="Table type: permanent, temporary, transient")
    if_not_exists: bool = Field(default=True, description="Add IF NOT EXISTS clause")

    model_config = {"populate_by_name": True}


class DDLResponse(BaseModel):
    """Response from DDL execution."""
    status: str = Field(..., description="Execution status: success, failed, dry_run")
    sql: str = Field(..., description="The generated SQL that was executed")
    runtime_type: str
    resolution_mode: str
    error: Optional[str] = Field(None, description="Error message if failed")


@router.post("/execute-ddl", response_model=DDLResponse)
async def execute_ddl(
    body: CreateTableRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Execute a CREATE TABLE DDL on the runtime.

    Used by the Create Table wizard when user clicks "Save Table to Schema"
    to actually create the table on the selected runtime (e.g., Snowflake).
    """
    try:
        provider, runtime_type, resolution_mode = _resolve_runtime_provider(
            db, ctx.workspace_id, body.runtime_id
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Failed to resolve runtime provider: %s", e)
        raise HTTPException(status_code=500, detail=f"Failed to connect to runtime: {str(e)}")

    try:
        # Build the DDL definition matching what execute_ddl expects
        definition = {
            "database": body.database,
            "schema": body.schema_name,
            "table_name": body.table_name,
            "columns": [
                {
                    "name": col.name,
                    "data_type": col.data_type,
                    "nullable": col.nullable,
                    **({"default": col.default} if col.default else {}),
                }
                for col in body.columns
            ],
        }

        # Add IF NOT EXISTS via the table_type handling
        if body.if_not_exists:
            definition["if_not_exists"] = True

        result = provider.execute_ddl(
            operation="create",
            target="table",
            definition=definition,
        )

        return DDLResponse(
            status=result.get("status", "unknown"),
            sql=result.get("sql", ""),
            runtime_type=runtime_type,
            resolution_mode=resolution_mode,
            error=result.get("error"),
        )

    except Exception as e:
        logger.error("DDL execution failed: %s", e)
        raise HTTPException(status_code=500, detail=f"DDL execution failed: {str(e)}")
    finally:
        try:
            if hasattr(provider, "close_session"):
                provider.close_session()
        except Exception:
            pass
