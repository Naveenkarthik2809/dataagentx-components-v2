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
from app.models.cloud_credentials import CloudCredential
from app.services.pipelines.credential_resolver import resolve_cloud_credential
from app.models.workspace_service_configs import WorkspaceServiceConfig
from app.services.encryption_service import EncryptionService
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


def _get_runtime_type_from_id(db: Session, runtime_id: str | None) -> str:
    """Look up the runtime_type from a system runtime ID.

    If runtime_id is None, returns the first active system runtime's type,
    or falls back to PIPELINE_EXECUTION_MODE / "snowflake".
    """
    import os
    if not runtime_id:
        # Fall back to first active system runtime or env default
        runtime = db.query(SystemRuntime).filter(SystemRuntime.is_active == True).first()  # noqa: E712
        if runtime:
            return runtime.runtime_type
        return os.environ.get("PIPELINE_EXECUTION_MODE", "snowflake")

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
    runtime_id: Optional[str] = Field(
        default=None,
        description="System runtime ID (UUID). Used to determine runtime_type dynamically. "
                    "If omitted, falls back to the first active system runtime or PIPELINE_EXECUTION_MODE env.",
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
    warehouses: list[str] = Field(default_factory=list)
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

        # Discover warehouses (lightweight — SHOW WAREHOUSES is fast)
        warehouses_list = []
        try:
            wh_rows = provider._session.sql("SHOW WAREHOUSES").collect()
            warehouses_list = [row["name"] for row in wh_rows]
        except Exception as e:
            logger.warning("Failed to discover warehouses: %s", e)

        return SchemaTreeResponse(
            databases=tree,
            warehouses=warehouses_list,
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

        rows = provider.execute_query_to_rows(preview_sql)
        if rows:
            columns = list(rows[0].keys())
            row_data = []
            for row in rows:
                cleaned = {}
                for k, v in row.items():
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

# ─── Lightweight Database & Schema Listing (for node config dropdowns) ────────


@router.post("/databases")
async def list_databases(
    body: SchemaDiscoveryRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """List all accessible databases from the runtime.

    Used by pipeline node config dropdowns (SQL Statement, Run Stored Procedure, etc.)
    to populate the database select field with real data from the connected runtime.
    """
    try:
        provider, runtime_type, resolution_mode = _resolve_runtime_provider(
            db, ctx.workspace_id, body.runtime_id
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Failed to resolve runtime provider for databases: %s", e)
        raise HTTPException(status_code=500, detail=f"Failed to connect to runtime: {str(e)}")

    try:
        result = provider.discover_schema(level="databases")
        databases = result.get("items", [])
        return {
            "success": True,
            "data": {
                "databases": databases,
                "runtime_type": runtime_type,
                "resolution_mode": resolution_mode,
            },
        }
    except Exception as e:
        logger.error("Database listing failed: %s", e)
        raise HTTPException(status_code=500, detail=f"Database listing failed: {str(e)}")
    finally:
        try:
            if hasattr(provider, "close_session"):
                provider.close_session()
        except Exception:
            pass


class SchemasRequest(SchemaDiscoveryRequest):
    """Request for listing schemas within a specific database."""
    database: str = Field(..., description="Database name to list schemas for")


@router.post("/schemas-for-database")
async def list_schemas_for_database(
    body: SchemasRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """List all schemas within a specific database.

    Used by pipeline node config dropdowns to populate the schema select field
    after a database has been selected.
    """
    try:
        provider, runtime_type, resolution_mode = _resolve_runtime_provider(
            db, ctx.workspace_id, body.runtime_id
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Failed to resolve runtime provider for schemas: %s", e)
        raise HTTPException(status_code=500, detail=f"Failed to connect to runtime: {str(e)}")

    try:
        result = provider.discover_schema(level="schemas", database=body.database)
        schemas = result.get("items", [])
        return {
            "success": True,
            "data": {
                "database": body.database,
                "schemas": schemas,
                "runtime_type": runtime_type,
                "resolution_mode": resolution_mode,
            },
        }
    except Exception as e:
        logger.error("Schema listing failed for %s: %s", body.database, e)
        raise HTTPException(status_code=500, detail=f"Schema listing failed: {str(e)}")
    finally:
        try:
            if hasattr(provider, "close_session"):
                provider.close_session()
        except Exception:
            pass


# ─── DDL Execution (continued) ────────────────────────────────────────────────


class DDLColumnDef(BaseModel):
    """Column definition for DDL operations."""
    name: str = Field(..., description="Column name")
    data_type: str = Field(..., description="SQL data type (e.g., VARCHAR, INTEGER)")
    nullable: bool = Field(default=True, description="Whether the column allows NULL")
    default: Optional[str] = Field(None, description="Default value expression")
    precision: Optional[str] = Field(None, description="Numeric precision")
    scale: Optional[str] = Field(None, description="Numeric scale")
    unique: bool = Field(default=False, description="Whether the column has a UNIQUE constraint")
    masking_policy: Optional[str] = Field(None, description="Snowflake masking policy name")


class CreateTableRequest(BaseModel):
    """Request to create a table on the runtime."""
    runtime_id: Optional[str] = Field(None, description="System runtime ID — omit to use workspace default")
    pipeline_id: Optional[str] = Field(None, description="Pipeline ID — when set, routes through single-node executor")
    node_id: Optional[str] = Field(None, description="Node ID — when set with pipeline_id, uses Temporal workflow execution")
    database: str = Field(..., description="Database name")
    schema_name: str = Field(..., alias="schema", description="Schema name")
    table_name: str = Field(..., description="Table name to create")
    columns: list[DDLColumnDef] = Field(..., min_length=1, description="Column definitions")
    table_type: str = Field(default="permanent", description="Table type: permanent, temporary, transient")
    if_not_exists: bool = Field(default=True, description="Add IF NOT EXISTS clause")
    primary_keys: Optional[str] = Field(None, description="Comma-separated primary key columns")
    clustering_keys: Optional[str] = Field(None, description="Comma-separated clustering key columns")
    data_retention: Optional[int] = Field(None, description="Data retention time in days")
    comment: Optional[str] = Field(None, description="Table comment")
    masking_policy: Optional[str] = Field(None, description="Table-level masking policy")
    create_method: Optional[str] = Field(None, description="Create method: create_if_not_exists, create_or_replace, create")

    model_config = {"populate_by_name": True}


class DDLResponse(BaseModel):
    """Response from DDL execution."""
    status: str = Field(..., description="Execution status: success, failed, running, dry_run")
    sql: str = Field(..., description="The generated SQL that was executed")
    runtime_type: str
    resolution_mode: str
    error: Optional[str] = Field(None, description="Error message if failed")
    run_id: Optional[str] = Field(None, description="Transfer run ID (when routed through Temporal)")
    workflow_id: Optional[str] = Field(None, description="Temporal workflow ID (when routed through Temporal)")


@router.post("/execute-ddl", response_model=DDLResponse)
async def execute_ddl(
    body: CreateTableRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Execute a CREATE TABLE DDL on the runtime.

    When pipeline_id and node_id are provided, routes through the single-node
    Temporal workflow executor for consistency with pipeline execution.
    Otherwise, executes directly on the runtime (schema wizard path).
    """
    # ── Pipeline node execution path (via Temporal) ───────────────────────
    if body.pipeline_id and body.node_id:
        from uuid import UUID
        from app.temporal.pipeline_service import TemporalPipelineService

        service = TemporalPipelineService()
        try:
            result = await service.start_single_node_execution(
                db=db,
                pipeline_id=UUID(body.pipeline_id),
                workspace_id=ctx.workspace_id,
                actor_id=ctx.user.user_id,
                node_id=body.node_id,
            )
            db.commit()
        except HTTPException:
            db.commit()
            raise
        except Exception as e:
            db.commit()
            logger.error("Single-node DDL execution failed: %s", e)
            raise HTTPException(status_code=500, detail=f"DDL execution failed: {str(e)}")

        return DDLResponse(
            status="running",
            sql="",
            runtime_type="temporal",
            resolution_mode="pipeline_node",
            error=None,
            run_id=result.get("run_id"),
            workflow_id=result.get("workflow_id"),
        )

    # ── Direct execution path (schema wizard) ─────────────────────────────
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
                    **({"precision": col.precision} if col.precision else {}),
                    **({"scale": col.scale} if col.scale else {}),
                    **({"unique": True} if col.unique else {}),
                    **({"masking_policy": col.masking_policy} if col.masking_policy else {}),
                }
                for col in body.columns
            ],
            "table_type": body.table_type,
        }

        # Add IF NOT EXISTS (not applicable for CREATE OR REPLACE)
        if body.if_not_exists and body.create_method != "create_or_replace":
            definition["if_not_exists"] = True

        # Add optional table-level properties
        if body.primary_keys:
            definition["primary_keys"] = body.primary_keys
        if body.clustering_keys:
            definition["clustering_keys"] = body.clustering_keys
        if body.data_retention is not None:
            definition["data_retention"] = body.data_retention
        if body.comment:
            definition["comment"] = body.comment
        if body.masking_policy:
            definition["masking_policy"] = body.masking_policy
        if body.create_method:
            definition["create_method"] = body.create_method

        # Auto-create masking policies referenced by columns (if they don't exist)
        masking_policies_to_create = set()
        for col in body.columns:
            if col.masking_policy:
                masking_policies_to_create.add(col.masking_policy)
        # Also include table-level masking policy
        if body.masking_policy:
            masking_policies_to_create.add(body.masking_policy)

        for policy_name in masking_policies_to_create:
            # Determine the masking SQL based on the policy type
            if policy_name == "partial_mask":
                policy_sql = (
                    f"CREATE MASKING POLICY IF NOT EXISTS {body.database}.{body.schema_name}.{policy_name} "
                    f"AS (val STRING) RETURNS STRING -> "
                    f"CASE WHEN CURRENT_ROLE() IN ('ACCOUNTADMIN','SYSADMIN') THEN val "
                    f"ELSE CONCAT(LEFT(val, 1), REPEAT('*', LENGTH(val) - 2), RIGHT(val, 1)) END"
                )
            else:
                # Default: full_mask
                policy_sql = (
                    f"CREATE MASKING POLICY IF NOT EXISTS {body.database}.{body.schema_name}.{policy_name} "
                    f"AS (val STRING) RETURNS STRING -> "
                    f"CASE WHEN CURRENT_ROLE() IN ('ACCOUNTADMIN','SYSADMIN') THEN val "
                    f"ELSE '***MASKED***' END"
                )
            try:
                provider.execute_query(policy_sql)
            except Exception as e:
                logger.warning("Failed to create masking policy %s: %s", policy_name, e)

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


# ─── Table Write / Rewrite / Update Execution ─────────────────────────────────


class WriteTableRequest(BaseModel):
    """Request to write data into an existing table (INSERT / TRUNCATE+INSERT)."""
    runtime_id: Optional[str] = Field(None, description="System runtime ID")
    database: str = Field(..., description="Target database")
    schema_name: str = Field(..., alias="schema", description="Target schema")
    table_name: str = Field(..., description="Target table name")
    source_query: str = Field(..., description="SELECT query that produces source data")
    write_mode: str = Field(default="append", description="append | truncate")
    column_mapping: Optional[str] = Field(None, description="Comma-separated target=source pairs")
    fix_data_types: bool = Field(default=False, description="Cast source columns to match target")
    order_by: Optional[str] = Field(None, description="Optional ORDER BY columns")
    model_config = {"populate_by_name": True}


class RewriteTableRequest(BaseModel):
    """Request to replace a table with fresh data (CREATE OR REPLACE TABLE AS SELECT)."""
    runtime_id: Optional[str] = Field(None)
    database: str = Field(...)
    schema_name: str = Field(..., alias="schema")
    table_name: str = Field(...)
    source_query: str = Field(...)
    order_by: Optional[str] = Field(None)
    model_config = {"populate_by_name": True}


class UpdateTableRequest(BaseModel):
    """Request to merge/update existing rows (MERGE INTO ... USING ...)."""
    runtime_id: Optional[str] = Field(None)
    database: str = Field(...)
    schema_name: str = Field(..., alias="schema")
    table_name: str = Field(...)
    target_alias: str = Field(default="target")
    source_alias: str = Field(default="input")
    join_expression: str = Field(...)
    when_matched: Optional[str] = Field(None)
    update_mapping: str = Field(...)
    include_not_matched: bool = Field(default=False)
    source_query: str = Field(...)
    model_config = {"populate_by_name": True}


@router.post("/execute-write", response_model=DDLResponse)
async def execute_write(
    body: WriteTableRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Write data into a table (Table Output node). Creates the table if it doesn't exist."""
    try:
        provider, runtime_type, resolution_mode = _resolve_runtime_provider(
            db, ctx.workspace_id, body.runtime_id
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to connect to runtime: {str(e)}")

    full_table = f"{body.schema_name}.{body.table_name}"

    try:
        # Auto-create the target table if it doesn't exist (using CTAS with LIMIT 0 for schema, then INSERT)
        create_sql = (
            f"CREATE TABLE IF NOT EXISTS {full_table} AS\n"
            f"SELECT * FROM ({body.source_query}) LIMIT 0;"
        )
        try:
            provider.execute_query(create_sql)
        except Exception:
            # Table might already exist or CTAS not supported — continue with INSERT
            pass

        if body.write_mode == "truncate":
            truncate_sql = f"TRUNCATE TABLE {full_table};"
            provider.execute_query(truncate_sql)

        col_clause = ""
        if body.column_mapping:
            # column_mapping is "target1=source1,target2=source2"
            pairs = [p.strip() for p in body.column_mapping.split(",") if "=" in p]
            target_cols = ", ".join(p.split("=")[0].strip() for p in pairs)
            select_cols = ", ".join(p.split("=")[1].strip() for p in pairs)
            col_clause = f"({target_cols})"
            select_part = f"SELECT {select_cols}"
        else:
            select_part = "SELECT *"

        order_clause = f" ORDER BY {body.order_by}" if body.order_by else ""
        sql = (
            f"INSERT INTO {full_table} {col_clause}\n"
            f"{select_part} FROM ({body.source_query}){order_clause}"
        ).strip()

        result = provider.execute_query(sql)
        return DDLResponse(
            status="success",
            sql=sql,
            runtime_type=runtime_type,
            resolution_mode=resolution_mode,
        )
    except Exception as e:
        logger.error("execute-write failed: %s", e)
        raise HTTPException(status_code=500, detail=f"Write execution failed: {str(e)}")
    finally:
        try:
            if hasattr(provider, "close_session"):
                provider.close_session()
        except Exception:
            pass


@router.post("/execute-rewrite", response_model=DDLResponse)
async def execute_rewrite(
    body: RewriteTableRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Replace a table with fresh data (Rewrite Table node)."""
    try:
        provider, runtime_type, resolution_mode = _resolve_runtime_provider(
            db, ctx.workspace_id, body.runtime_id
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to connect to runtime: {str(e)}")

    full_table = f"{body.schema_name}.{body.table_name}"
    order_clause = f" ORDER BY {body.order_by}" if body.order_by else ""
    sql = (
        f"CREATE OR REPLACE TABLE {full_table} AS\n"
        f"SELECT * FROM ({body.source_query}){order_clause}"
    )

    try:
        result = provider.execute_query(sql)
        return DDLResponse(
            status="success",
            sql=sql,
            runtime_type=runtime_type,
            resolution_mode=resolution_mode,
        )
    except Exception as e:
        logger.error("execute-rewrite failed: %s", e)
        raise HTTPException(status_code=500, detail=f"Rewrite execution failed: {str(e)}")
    finally:
        try:
            if hasattr(provider, "close_session"):
                provider.close_session()
        except Exception:
            pass


@router.post("/execute-update", response_model=DDLResponse)
async def execute_update(
    body: UpdateTableRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Merge/update existing rows (Table Update node)."""
    try:
        provider, runtime_type, resolution_mode = _resolve_runtime_provider(
            db, ctx.workspace_id, body.runtime_id
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to connect to runtime: {str(e)}")

    full_table = f"{body.schema_name}.{body.table_name}"
    matched_cond = f" AND {body.when_matched}" if body.when_matched else ""
    not_matched_clause = (
        "\nWHEN NOT MATCHED THEN INSERT VALUES (SELECT * FROM VALUES (1))"
        if body.include_not_matched else ""
    )
    sql = (
        f"MERGE INTO {full_table} AS {body.target_alias}\n"
        f"USING ({body.source_query}) AS {body.source_alias}\n"
        f"ON {body.join_expression}\n"
        f"WHEN MATCHED{matched_cond} THEN UPDATE SET {body.update_mapping}"
        f"{not_matched_clause}"
    )

    try:
        result = provider.execute_query(sql)
        return DDLResponse(
            status="success",
            sql=sql,
            runtime_type=runtime_type,
            resolution_mode=resolution_mode,
        )
    except Exception as e:
        logger.error("execute-update failed: %s", e)
        raise HTTPException(status_code=500, detail=f"Update execution failed: {str(e)}")
    finally:
        try:
            if hasattr(provider, "close_session"):
                provider.close_session()
        except Exception:
            pass

# ─── Stage Discovery & Creation ───────────────────────────────────────────────


class StagesRequest(SchemaDiscoveryRequest):
    """Request to list stages from the runtime."""
    database: Optional[str] = Field(None, description="Database to scope stage listing")
    schema_name: Optional[str] = Field(None, alias="schema", description="Schema to scope stage listing")
    model_config = {"populate_by_name": True}


class StageInfo(BaseModel):
    """Information about a single stage."""
    name: str = ""
    database_name: str = ""
    schema_name: str = ""
    url: str = ""
    stage_type: str = ""  # EXTERNAL, INTERNAL, etc.
    cloud: Optional[str] = ""  # AWS, AZURE, GCS
    comment: Optional[str] = ""


class StagesResponse(BaseModel):
    """Response listing available stages."""
    stages: list[StageInfo] = Field(default_factory=list)
    runtime_type: str
    resolution_mode: str


class CreateStageRequest(BaseModel):
    """Request to create a new external stage."""
    runtime_id: Optional[str] = Field(None, description="System runtime ID")
    database: str = Field(..., description="Database for the stage")
    schema_name: str = Field(..., alias="schema", description="Schema for the stage")
    stage_name: str = Field(..., description="Name of the stage to create")
    url: str = Field(..., description="S3 URL (e.g., s3://bucket-name/path/)")
    aws_key_id: Optional[str] = Field(None, description="AWS Access Key ID (optional if using storage integration)")
    aws_secret_key: Optional[str] = Field(None, description="AWS Secret Access Key")
    credential_id: Optional[str] = Field(None, description="Cloud credential ID to resolve AWS keys from")
    storage_integration: Optional[str] = Field(None, description="Snowflake storage integration name")
    file_format: Optional[str] = Field(None, description="Default file format (e.g., PARQUET, CSV)")
    comment: Optional[str] = Field(None, description="Stage comment")
    model_config = {"populate_by_name": True}


@router.post("/stages", response_model=StagesResponse)
async def list_stages(
    body: StagesRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """List available stages from the Snowflake runtime.

    Runs SHOW STAGES and returns parsed results. Optionally scoped to a
    specific database and schema.
    """
    try:
        provider, runtime_type, resolution_mode = _resolve_runtime_provider(
            db, ctx.workspace_id, body.runtime_id
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Failed to resolve runtime provider for stages: %s", e)
        raise HTTPException(status_code=500, detail=f"Failed to connect to runtime: {str(e)}")

    try:
        stages: list[StageInfo] = []

        raw_stages = provider.list_stages(
            database=body.database or None,
            schema=body.schema_name or None,
        )
        for s in raw_stages:
            stages.append(StageInfo(
                name=s.get("name") or "",
                database_name=s.get("database_name") or "",
                schema_name=s.get("schema_name") or "",
                url=s.get("url") or "",
                stage_type=s.get("stage_type") or "",
                cloud=s.get("cloud") or "",
                comment=s.get("comment") or "",
            ))

        return StagesResponse(
            stages=stages,
            runtime_type=runtime_type,
            resolution_mode=resolution_mode,
        )

    except Exception as e:
        logger.error("Stage listing failed: %s", e)
        raise HTTPException(status_code=500, detail=f"Stage listing failed: {str(e)}")
    finally:
        try:
            if hasattr(provider, "close_session"):
                provider.close_session()
        except Exception:
            pass


@router.post("/create-stage", response_model=DDLResponse)
async def create_stage(
    body: CreateStageRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Create a new external stage on the Snowflake runtime.

    Generates and executes a CREATE STAGE statement pointing to the
    specified S3 URL with optional credentials or storage integration.
    """
    try:
        provider, runtime_type, resolution_mode = _resolve_runtime_provider(
            db, ctx.workspace_id, body.runtime_id
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Failed to resolve runtime provider for create-stage: %s", e)
        raise HTTPException(status_code=500, detail=f"Failed to connect to runtime: {str(e)}")

    try:
        # Build CREATE STAGE SQL
        fqn = f'"{body.database}"."{body.schema_name}"."{body.stage_name}"'
        parts = [f"CREATE OR REPLACE STAGE {fqn}"]
        parts.append(f"  URL = '{body.url}'")

        # Resolve AWS credentials from credential_id if provided
        aws_key_id = body.aws_key_id
        aws_secret_key = body.aws_secret_key

        if body.credential_id and not (aws_key_id and aws_secret_key):
            try:
                creds = resolve_cloud_credential(db, body.credential_id)
                if creds:
                    aws_key_id = creds.get("access_key_id", "")
                    aws_secret_key = creds.get("secret_access_key", "")
            except Exception as e:
                logger.warning("Failed to resolve credential %s: %s", body.credential_id, e)

        # Credentials (either storage integration or direct keys)
        if body.storage_integration:
            parts.append(f"  STORAGE_INTEGRATION = {body.storage_integration}")
        elif aws_key_id and aws_secret_key:
            parts.append(f"  CREDENTIALS = (AWS_KEY_ID = '{aws_key_id}' AWS_SECRET_KEY = '{aws_secret_key}')")

        # File format
        if body.file_format:
            parts.append(f"  FILE_FORMAT = (TYPE = '{body.file_format}')")

        # Comment
        if body.comment:
            parts.append(f"  COMMENT = '{body.comment}'")

        sql = "\n".join(parts) + ";"

        # Execute
        provider.execute_query(sql)

        return DDLResponse(
            status="success",
            sql=sql,
            runtime_type=runtime_type,
            resolution_mode=resolution_mode,
        )

    except Exception as e:
        logger.error("Create stage failed: %s", e)
        raise HTTPException(status_code=500, detail=f"Create stage failed: {str(e)}")
    finally:
        try:
            if hasattr(provider, "close_session"):
                provider.close_session()
        except Exception:
            pass


# ─── Stage Schema Inference (Parquet/CSV column discovery) ────────────────────


class InferStageSchemaRequest(BaseModel):
    """Request to infer column schema from files in a stage."""
    runtime_id: Optional[str] = Field(None, description="System runtime ID")
    stage_name: str = Field(..., description="Stage name (e.g., my_s3_stage)")
    file_format: str = Field(default="PARQUET", description="File format type")
    prefix: Optional[str] = Field(None, description="Optional path prefix within the stage")
    database: Optional[str] = Field(None, description="Database where the stage resides")
    schema_name: Optional[str] = Field(None, alias="schema", description="Schema where the stage resides")

    model_config = {"populate_by_name": True}


class InferredColumn(BaseModel):
    """A column inferred from staged files."""
    name: str
    data_type: str
    nullable: bool = True
    order: int = 0


class InferStageSchemaResponse(BaseModel):
    """Response with inferred columns from staged files."""
    columns: list[InferredColumn] = Field(default_factory=list)
    file_count: int = 0
    runtime_type: str = ""
    resolution_mode: str = ""


@router.post("/infer-stage-schema", response_model=InferStageSchemaResponse)
async def infer_stage_schema(
    body: InferStageSchemaRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Infer column schema from files in a Snowflake stage.

    Uses Snowflake's INFER_SCHEMA function to discover column names and types
    from Parquet/CSV/JSON files in the specified stage. This enables the
    Mapping node to show source columns from S3 files.
    """
    try:
        provider, runtime_type, resolution_mode = _resolve_runtime_provider(
            db, ctx.workspace_id, body.runtime_id
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Failed to resolve runtime provider for infer-stage-schema: %s", e)
        raise HTTPException(status_code=500, detail=f"Failed to connect to runtime: {str(e)}")

    try:
        columns: list[InferredColumn] = []
        file_count = 0

        infer_result = provider.infer_schema_from_stage(
            stage_name=body.stage_name,
            file_format=body.file_format,
            prefix=body.prefix or "",
            database=body.database or None,
            schema=body.schema_name or None,
        )

        for col in infer_result.get("columns", []):
            columns.append(InferredColumn(
                name=col.get("name", ""),
                data_type=col.get("data_type", "VARCHAR"),
                nullable=col.get("nullable", True),
                order=col.get("order", 0),
            ))
        file_count = infer_result.get("file_count", 0)

        return InferStageSchemaResponse(
            columns=columns,
            file_count=file_count,
            runtime_type=runtime_type,
            resolution_mode=resolution_mode,
        )

    except Exception as e:
        logger.error("Infer stage schema failed: %s", e)
        raise HTTPException(status_code=500, detail=f"Schema inference failed: {str(e)}")
    finally:
        try:
            if hasattr(provider, "close_session"):
                provider.close_session()
        except Exception:
            pass


# ─── Data Type Discovery ──────────────────────────────────────────────────────


class DataTypesRequest(SchemaDiscoveryRequest):
    """Request the supported column data types for a runtime."""


class DataTypesResponse(BaseModel):
    """Response listing the column data types valid for the runtime."""
    data_types: list[str]
    runtime_type: str
    resolution_mode: str


@router.post("/data-types", response_model=DataTypesResponse)
async def get_data_types(
    body: DataTypesRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Return the column data types supported by the connected runtime.

    Resolves the runtime type from the runtime_id, then instantiates the
    provider WITHOUT creating a session (no DB connection needed — the type
    list is static per provider). Used by the frontend column editor dropdown.
    """
    try:
        runtime_type = _get_runtime_type_from_id(db, body.runtime_id)
        provider = get_runtime_provider(runtime_type, {})
        return DataTypesResponse(
            data_types=provider.get_supported_data_types(),
            runtime_type=runtime_type,
            resolution_mode="static",
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Failed to fetch data types for runtime '%s': %s", body.runtime_id, e)
        raise HTTPException(status_code=500, detail=f"Failed to fetch data types: {str(e)}")


# ─── Masking Policy Discovery & Creation ──────────────────────────────────────


class MaskingPoliciesRequest(SchemaDiscoveryRequest):
    """Request to list masking policies from the runtime."""
    database: Optional[str] = Field(None, description="Database to scope policy listing")
    schema_name: Optional[str] = Field(None, alias="schema", description="Schema to scope policy listing")
    model_config = {"populate_by_name": True}


class MaskingPolicyInfo(BaseModel):
    """Information about a single masking policy."""
    name: str
    database_name: str = ""
    schema_name: str = ""
    kind: str = ""  # MASKING_POLICY
    return_type: str = ""
    comment: str = ""


class MaskingPoliciesResponse(BaseModel):
    """Response listing available masking policies."""
    policies: list[MaskingPolicyInfo] = Field(default_factory=list)
    runtime_type: str
    resolution_mode: str


class CreateMaskingPolicyRequest(BaseModel):
    """Request to create a new masking policy."""
    runtime_id: Optional[str] = Field(None, description="System runtime ID")
    database: str = Field(..., description="Database for the policy")
    schema_name: str = Field(..., alias="schema", description="Schema for the policy")
    policy_name: str = Field(..., description="Name of the masking policy")
    mask_type: str = Field(
        default="full_mask",
        description="Mask type: full_mask, partial_mask, hash, custom",
    )
    data_type: str = Field(default="STRING", description="Input/return data type for the policy")
    visible_roles: list[str] = Field(
        default_factory=lambda: ["ACCOUNTADMIN", "SYSADMIN"],
        description="Roles that can see unmasked data",
    )
    custom_expression: Optional[str] = Field(
        None,
        description="Custom SQL expression for the ELSE branch (only used when mask_type='custom')",
    )
    comment: Optional[str] = Field(None, description="Policy comment")
    model_config = {"populate_by_name": True}


class CreateMaskingPolicyResponse(BaseModel):
    """Response from masking policy creation."""
    status: str
    sql: str
    policy_name: str
    qualified_name: str
    runtime_type: str
    resolution_mode: str
    error: Optional[str] = None


@router.post("/masking-policies", response_model=MaskingPoliciesResponse)
async def list_masking_policies(
    body: MaskingPoliciesRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """List available masking policies from the Snowflake runtime.

    Runs SHOW MASKING POLICIES and returns parsed results.
    """
    try:
        provider, runtime_type, resolution_mode = _resolve_runtime_provider(
            db, ctx.workspace_id, body.runtime_id
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Failed to resolve runtime provider for masking policies: %s", e)
        raise HTTPException(status_code=500, detail=f"Failed to connect to runtime: {str(e)}")

    try:
        rows = provider.fetch_masking_policies(
            database=body.database or None,
            schema_name=body.schema_name or None,
        )
        policies = [
            MaskingPolicyInfo(
                name=r["name"],
                database_name=r["database_name"],
                schema_name=r["schema_name"],
                kind=r["kind"],
                return_type=r["return_type"],
                comment=r["comment"],
            )
            for r in rows
        ]
        return MaskingPoliciesResponse(
            policies=policies,
            runtime_type=runtime_type,
            resolution_mode=resolution_mode,
        )

    except NotImplementedError as e:
        raise HTTPException(status_code=501, detail=str(e))
    except Exception as e:
        logger.error("Masking policy listing failed: %s", e)
        raise HTTPException(status_code=500, detail=f"Masking policy listing failed: {str(e)}")
    finally:
        try:
            if hasattr(provider, "close_session"):
                provider.close_session()
        except Exception:
            pass


@router.post("/create-masking-policy", response_model=CreateMaskingPolicyResponse)
async def create_masking_policy(
    body: CreateMaskingPolicyRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Create a new masking policy on the Snowflake runtime.

    Generates and executes a CREATE MASKING POLICY statement based on the
    selected mask_type. Supports: full_mask, partial_mask, hash, custom.
    """
    try:
        provider, runtime_type, resolution_mode = _resolve_runtime_provider(
            db, ctx.workspace_id, body.runtime_id
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Failed to resolve runtime provider for create-masking-policy: %s", e)
        raise HTTPException(status_code=500, detail=f"Failed to connect to runtime: {str(e)}")

    try:
        result = provider.create_masking_policy(
            database=body.database,
            schema_name=body.schema_name,
            policy_name=body.policy_name,
            data_type=body.data_type,
            mask_type=body.mask_type,
            visible_roles=body.visible_roles,
            comment=body.comment or "",
            custom_expression=body.custom_expression or "",
        )
        return CreateMaskingPolicyResponse(
            status=result["status"],
            sql=result["sql"],
            policy_name=result["policy_name"],
            qualified_name=result["qualified_name"],
            runtime_type=runtime_type,
            resolution_mode=resolution_mode,
        )

    except NotImplementedError as e:
        raise HTTPException(status_code=501, detail=str(e))
    except Exception as e:
        logger.error("Create masking policy failed: %s", e)
        raise HTTPException(status_code=500, detail=f"Create masking policy failed: {str(e)}")
    finally:
        try:
            if hasattr(provider, "close_session"):
                provider.close_session()
        except Exception:
            pass


class DeleteMaskingPolicyRequest(BaseModel):
    """Request to delete a masking policy."""
    runtime_id: Optional[str] = Field(None, description="System runtime ID")
    database: str = Field(..., description="Database name")
    schema_name: str = Field(..., alias="schema", description="Schema name")
    policy_name: str = Field(..., description="Policy name to delete")

    model_config = {"populate_by_name": True}


@router.post("/delete-masking-policy")
async def delete_masking_policy(
    body: DeleteMaskingPolicyRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Delete a masking policy from the runtime."""
    try:
        provider, runtime_type, resolution_mode = _resolve_runtime_provider(
            db, ctx.workspace_id, body.runtime_id
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Failed to resolve runtime provider for delete-masking-policy: %s", e)
        raise HTTPException(status_code=500, detail=f"Failed to connect to runtime: {str(e)}")

    try:
        sql = f'DROP MASKING POLICY IF EXISTS "{body.database}"."{body.schema_name}"."{body.policy_name}"'
        provider.execute_query(sql)
        return {"status": "success", "sql": sql}
    except Exception as e:
        logger.error("Delete masking policy failed: %s", e)
        raise HTTPException(status_code=500, detail=f"Delete masking policy failed: {str(e)}")
    finally:
        try:
            if hasattr(provider, "close_session"):
                provider.close_session()
        except Exception:
            pass
