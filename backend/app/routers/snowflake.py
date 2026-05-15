"""
Snowflake Schema Discovery router — browse databases, schemas, tables, and execute queries.

Provides:
- GET /schemas — list databases → schemas → tables tree
- GET /schemas/{database}/{schema}/{table} — get column definitions
- GET /schemas/{database}/{schema}/{table}/preview — preview table data (first N rows)
- POST /query — execute ad-hoc query

Execution Resolution Logic:
- Resolves system vs user Snowflake connection based on PIPELINE_EXECUTION_MODE env flag
- "system" mode: uses admin-configured system runtime (system_runtimes table)
- "user" mode: uses workspace's own Snowflake service config (workspace_service_configs table)

🔒 PROTECTED: All endpoints require Keycloak JWT authentication
"""

import os
from typing import Any, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.response import success_response
from app.core.workspace import WorkspaceContext, get_workspace_context

router = APIRouter()


# ─── Execution Resolution Logic ───────────────────────────────────────────────


def _resolve_execution_mode() -> str:
    """Resolve the pipeline execution mode from environment.

    Returns:
        "system" or "user" — determines which Snowflake connection to use.
    """
    return os.environ.get("PIPELINE_EXECUTION_MODE", "system")


def _resolve_snowflake_connection(
    db: Session,
    workspace_id: UUID,
) -> dict[str, Any]:
    """Resolve the correct Snowflake connection based on PIPELINE_EXECUTION_MODE.

    - "system": Use admin-configured system runtime (system_runtimes table)
    - "user": Use workspace's own Snowflake service config (workspace_service_configs table)

    Returns a dict with connection details (placeholder — actual connection logic TBD).

    Raises:
        HTTPException 404: No active system Snowflake runtime configured (system mode)
        HTTPException 422: No Snowflake account configured for workspace (user mode)
    """
    mode = _resolve_execution_mode()

    if mode == "system":
        # Placeholder: In production, query SystemRuntime table for active snowflake runtime
        # runtime = db.query(SystemRuntime).filter(
        #     SystemRuntime.workspace_id == workspace_id,
        #     SystemRuntime.runtime_type == "snowflake",
        #     SystemRuntime.status == "active",
        # ).first()
        # if not runtime:
        #     raise HTTPException(404, "No active system Snowflake runtime configured")
        # return SnowflakeConfig.from_system_runtime(runtime)
        return {
            "mode": "system",
            "workspace_id": str(workspace_id),
            "resolved": True,
            "message": "Using system Snowflake runtime (placeholder)",
        }

    elif mode == "user":
        # Placeholder: In production, query WorkspaceServiceConfig for active snowflake config
        # config = db.query(WorkspaceServiceConfig).filter(
        #     WorkspaceServiceConfig.workspace_id == workspace_id,
        #     WorkspaceServiceConfig.service_type == "snowflake",
        #     WorkspaceServiceConfig.status == "active",
        # ).first()
        # if not config:
        #     raise HTTPException(
        #         422,
        #         "No Snowflake account configured for this workspace. "
        #         "Configure in Settings → Integrations.",
        #     )
        # return SnowflakeConfig.from_workspace_service(config)
        return {
            "mode": "user",
            "workspace_id": str(workspace_id),
            "resolved": True,
            "message": "Using user workspace Snowflake config (placeholder)",
        }

    else:
        raise HTTPException(
            status_code=500,
            detail=f"Invalid PIPELINE_EXECUTION_MODE: '{mode}'. Must be 'system' or 'user'.",
        )


# ─── Response Schemas ─────────────────────────────────────────────────────────


class ColumnDefinition(BaseModel):
    """Column definition for a Snowflake table."""
    name: str
    data_type: str
    nullable: bool = True
    default: Optional[str] = None
    comment: Optional[str] = None


class TableInfo(BaseModel):
    """Table info within a schema."""
    name: str
    type: str = "TABLE"  # TABLE or VIEW


class SchemaInfo(BaseModel):
    """Schema info within a database."""
    name: str
    tables: list[TableInfo] = Field(default_factory=list)


class DatabaseInfo(BaseModel):
    """Database info in the schema tree."""
    name: str
    schemas: list[SchemaInfo] = Field(default_factory=list)


class SchemaTreeResponse(BaseModel):
    """Full schema tree: databases → schemas → tables."""
    databases: list[DatabaseInfo] = Field(default_factory=list)
    execution_mode: str
    message: str


class ColumnListResponse(BaseModel):
    """Column definitions for a specific table."""
    database: str
    schema_name: str = Field(alias="schema")
    table: str
    columns: list[ColumnDefinition] = Field(default_factory=list)
    execution_mode: str

    model_config = {"populate_by_name": True}


class TablePreviewResponse(BaseModel):
    """Preview data for a table (first N rows)."""
    database: str
    schema_name: str = Field(alias="schema")
    table: str
    columns: list[str] = Field(default_factory=list)
    rows: list[dict[str, Any]] = Field(default_factory=list)
    row_count: int = 0
    execution_mode: str

    model_config = {"populate_by_name": True}


class QueryRequest(BaseModel):
    """Request body for ad-hoc query execution."""
    sql: str = Field(..., description="SQL query to execute")
    limit: int = Field(default=100, ge=1, le=10000, description="Maximum rows to return")


class QueryResponse(BaseModel):
    """Response for ad-hoc query execution."""
    columns: list[str] = Field(default_factory=list)
    rows: list[dict[str, Any]] = Field(default_factory=list)
    row_count: int = 0
    execution_mode: str
    message: str


# ─── Endpoints ────────────────────────────────────────────────────────────────


@router.get("/schemas")
async def list_schemas(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """List databases → schemas → tables tree.

    Resolves the correct Snowflake connection (system or user) based on
    the PIPELINE_EXECUTION_MODE environment flag, then queries the
    information_schema to build the schema tree.

    Placeholder implementation — returns empty tree structure.
    Actual Snowflake connection will be implemented later.
    """
    connection_info = _resolve_snowflake_connection(db, ctx.workspace_id)

    # Placeholder: actual implementation will query Snowflake INFORMATION_SCHEMA
    return success_response(data=SchemaTreeResponse(
        databases=[],
        execution_mode=connection_info["mode"],
        message=f"Schema discovery placeholder. {connection_info['message']}",
    ).model_dump(mode="json"))


@router.get("/schemas/{database}/{schema}/{table}")
async def get_table_columns(
    database: str,
    schema: str,
    table: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Get column definitions for a specific table.

    Resolves the correct Snowflake connection and queries
    INFORMATION_SCHEMA.COLUMNS for the specified table.

    Placeholder implementation — returns empty columns list.
    Actual Snowflake connection will be implemented later.
    """
    connection_info = _resolve_snowflake_connection(db, ctx.workspace_id)

    # Placeholder: actual implementation will query Snowflake INFORMATION_SCHEMA.COLUMNS
    return success_response(data=ColumnListResponse(
        database=database,
        schema=schema,
        table=table,
        columns=[],
        execution_mode=connection_info["mode"],
    ).model_dump(mode="json", by_alias=True))


@router.get("/schemas/{database}/{schema}/{table}/preview")
async def preview_table_data(
    database: str,
    schema: str,
    table: str,
    limit: int = Query(default=50, ge=1, le=1000, description="Number of rows to preview"),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Preview table data (first N rows).

    Resolves the correct Snowflake connection and executes
    SELECT * FROM {database}.{schema}.{table} LIMIT {limit}.

    Placeholder implementation — returns empty preview.
    Actual Snowflake connection will be implemented later.
    """
    connection_info = _resolve_snowflake_connection(db, ctx.workspace_id)

    # Placeholder: actual implementation will execute SELECT * ... LIMIT N
    return success_response(data=TablePreviewResponse(
        database=database,
        schema=schema,
        table=table,
        columns=[],
        rows=[],
        row_count=0,
        execution_mode=connection_info["mode"],
    ).model_dump(mode="json", by_alias=True))


@router.post("/query")
async def execute_query(
    body: QueryRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Execute an ad-hoc SQL query against Snowflake.

    Resolves the correct Snowflake connection and executes the provided
    SQL query with the specified row limit.

    Placeholder implementation — returns empty result set.
    Actual Snowflake connection will be implemented later.
    """
    connection_info = _resolve_snowflake_connection(db, ctx.workspace_id)

    # Placeholder: actual implementation will execute the SQL query via Snowflake connector
    return success_response(data=QueryResponse(
        columns=[],
        rows=[],
        row_count=0,
        execution_mode=connection_info["mode"],
        message=f"Query execution placeholder. {connection_info['message']}",
    ).model_dump(mode="json"))
